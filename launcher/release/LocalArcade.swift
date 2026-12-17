import AppKit
import WebKit

private final class DirectConnection: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

struct ArcadeRoutes {
    struct Game: Decodable {
        let id: String
        let port: Int
        let url: URL
        let state: String
        let available: Bool
    }

    let library: URL
    let games: [Game]
    let checking: Bool

    static func discover(_ library: URL, checking: Bool) async throws -> ArcadeRoutes {
        guard let port = library.port, (1025...65535).contains(port),
              checking || [4780, 4880].contains(port),
              let host = library.host, ["localhost", "127.0.0.1"].contains(host),
              library.absoluteString == "http://\(host):\(port)/" else {
            throw URLError(.unsupportedURL)
        }
        let games = try await status(library)
        let ports = Set(games.map(\.port))
        let allowed = ["crosswind": [4781], "afterlight": [4782, 4882], "parallax": [4783]]
        guard games.count == 3, Set(games.map(\.id)) == Set(allowed.keys),
              ports.count == 3, !ports.contains(port),
              games.allSatisfy({ game in
                  (1025...65535).contains(game.port) &&
                  (checking || allowed[game.id]?.contains(game.port) == true) &&
                  game.url.absoluteString == "http://localhost:\(game.port)/"
              }) else { throw URLError(.badServerResponse) }
        return ArcadeRoutes(library: library, games: games, checking: checking)
    }

    private static func status(_ library: URL) async throws -> [Game] {
        struct Reply: Decodable { let games: [Game] }
        let configuration = URLSessionConfiguration.ephemeral
        configuration.urlCache = nil
        configuration.httpCookieStorage = nil
        configuration.urlCredentialStorage = nil
        configuration.timeoutIntervalForResource = 5
        let session = URLSession(configuration: configuration, delegate: DirectConnection(), delegateQueue: nil)
        defer { session.finishTasksAndInvalidate() }
        let url = library.appendingPathComponent("api/status")
        let (data, response) = try await session.data(from: url)
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              response.mimeType == "application/json", data.count <= 32768 else {
            throw URLError(.badServerResponse)
        }
        return try JSONDecoder().decode(Reply.self, from: data).games
    }

    func game(at url: URL?) -> Game? {
        guard let url = url, url.scheme == "http", url.host == "localhost",
              url.user == nil, url.password == nil, let port = url.port,
              let game = games.first(where: { $0.port == port }),
              url.path == "/" || url.path == "/index.html" ||
              (game.id == "parallax" && url.path == "/roam.html") else { return nil }
        return game
    }

    func current(_ game: Game) async -> Bool {
        let entries = try? await Self.status(library)
        return entries?.contains {
            $0.id == game.id && $0.port == game.port && $0.url == game.url && $0.available && $0.state == "running"
        } == true
    }

    // A content blocker applies to subresources too. Do not use wildcards
    // for hosts or ports. The game clients open one local match socket.
    func contentRules() async throws -> WKContentRuleList {
        var patterns = ["^data:", "^blob:"]
        for url in [library] + games.map(\.url) {
            let origin = url.absoluteString.replacingOccurrences(of: ".", with: "\\.")
            patterns.append("^" + origin)
        }
        for game in games where game.id != "afterlight" {
            patterns.append("^ws://localhost:\(game.port)/match$")
        }
        func rule(_ pattern: String, _ action: String) -> [String: Any] {
            ["trigger": ["url-filter": pattern], "action": ["type": action]]
        }
        let rules = [rule(".*", "block")] + patterns.map { rule($0, "ignore-previous-rules") }
        let data = try JSONSerialization.data(withJSONObject: rules)
        let source = String(decoding: data, as: UTF8.self)
        let storage = FileManager.default.temporaryDirectory.appendingPathComponent("ArcadeRules-" + UUID().uuidString)
        try FileManager.default.createDirectory(at: storage, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: storage) }
        guard let result = try await WKContentRuleListStore(url: storage).compileContentRuleList(
            forIdentifier: "ArcadeLocal", encodedContentRuleList: source)
            else { throw URLError(.cannotDecodeContentData) }
        return result
    }
}

@MainActor
final class ArcadeWeb: NSObject, WKNavigationDelegate, WKUIDelegate {
    let routes: ArcadeRoutes
    let view: WKWebView
    var onPage: ((ArcadeRoutes.Game?) -> Void)?
    var onFailure: ((String) -> Void)?
    private(set) var loaded = false
    private(set) var failed = false

    // An isolated content world records the actual choice. Page JavaScript
    // cannot grant permission or call the native application.
    private static let cameraChoice = """
    (() => {
        let intent = -Infinity
        document.addEventListener('click', event => {
            if (!event.isTrusted || !(event.target instanceof Element)) return
            const button = event.target.closest('button')
            intent = button?.matches('#play-camera,#camera-practice,#swap-controls,[data-do=camera],[data-do=retry],[data-do=recalibrate]')
                ? performance.now() : -Infinity
        }, true)
        globalThis.consumeCameraChoice = () => {
            const requested = performance.now() - intent < 4000
            intent = -Infinity
            return requested
        }
    })()
    """

    init(routes: ArcadeRoutes, rules: WKContentRuleList) {
        self.routes = routes
        let config = WKWebViewConfiguration()
        config.websiteDataStore = routes.checking ? .nonPersistent() : .default()
        config.allowsAirPlayForMediaPlayback = false
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.preferences.isElementFullscreenEnabled = !routes.checking
        config.userContentController.add(rules)
        if routes.checking {
            if #available(macOS 14, *) { config.preferences.inactiveSchedulingPolicy = .none }
            config.mediaTypesRequiringUserActionForPlayback = .all
        } else {
            config.userContentController.addUserScript(WKUserScript(source: Self.cameraChoice,
                injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .defaultClient))
        }
        view = WKWebView(frame: NSRect(x: 0, y: 0, width: 1360, height: 780), configuration: config)
        super.init()
        view.navigationDelegate = self
        view.uiDelegate = self
        view.allowsLinkPreview = false
        view.allowsBackForwardNavigationGestures = false
        view.underPageBackgroundColor = NSColor(srgbRed: 0.03, green: 0.05, blue: 0.065, alpha: 1)
    }

    func open() {
        loaded = false
        failed = false
        if view.cameraCaptureState != .none { view.setCameraCaptureState(.none, completionHandler: nil) }
        view.load(URLRequest(url: routes.library, cachePolicy: .reloadIgnoringLocalCacheData))
    }

    func close() {
        view.uiDelegate = nil
        view.navigationDelegate = nil
        view.stopLoading()
        view.setCameraCaptureState(.none, completionHandler: nil)
        view.setAllMediaPlaybackSuspended(true, completionHandler: nil)
        view.removeFromSuperview()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard action.targetFrame?.isMainFrame == true, !action.shouldPerformDownload,
              action.request.httpMethod == "GET", let target = action.request.url else { return .cancel }
        if target == routes.library { return .allow }
        guard let game = routes.game(at: target), await routes.current(game) else { return .cancel }
        return .allow
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        guard response.isForMainFrame, response.canShowMIMEType,
              response.response.mimeType == "text/html",
              let url = response.response.url, url == routes.library || routes.game(at: url) != nil else { return .cancel }
        return .allow
    }

    func webView(_ webView: WKWebView, decideMediaCapturePermissionsFor origin: WKSecurityOrigin,
                 initiatedBy frame: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision {
        guard !routes.checking, type == .camera, frame.isMainFrame,
              NSApp.isActive, webView.window?.isKeyWindow == true,
              let game = routes.game(at: webView.url), game.id == "parallax",
              origin.protocol == "http", origin.host == "localhost", origin.port == game.port,
              routes.game(at: frame.request.url)?.id == game.id else { return .deny }
        let choice = try? await webView.evaluateJavaScript("consumeCameraChoice()", in: frame, contentWorld: .defaultClient)
        guard choice as? Bool == true, await routes.current(game),
              webView.window?.isKeyWindow == true, routes.game(at: webView.url)?.id == game.id else { return .deny }
        return .prompt
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loaded = true
        onPage?(routes.game(at: webView.url))
    }

    private func failure(_ error: Error) {
        if (error as NSError).code == NSURLErrorCancelled { return }
        failed = true
        onFailure?("The local page could not load. Return to the library and try again.")
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        failure(error)
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        failure(error)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        failed = true
        onFailure?("The game view stopped. Reopen the library to continue.")
    }
}
