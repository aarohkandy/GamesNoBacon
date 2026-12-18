import AppKit
import WebKit

// One window and one game at a time. Closing the window releases the WebGL
// client, while the library and any hosted matches remain under menu control.
@MainActor
final class ArcadeWindow: NSObject, NSWindowDelegate {
    private let routes: ArcadeRoutes
    private let rules: WKContentRuleList
    private let window: NSWindow
    private let back = NSButton()
    private var web: ArcadeWeb?
    private var zoom = 1.0

    init(routes: ArcadeRoutes, rules: WKContentRuleList) {
        self.routes = routes
        self.rules = rules
        let screen = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1440, height: 900)
        let rect = NSRect(x: 0, y: 0, width: min(1440, screen.width - 56),
                          height: min(900, screen.height - 88))
        window = NSWindow(contentRect: rect, styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: true)
        super.init()
        window.title = "Play Arcade"
        window.appearance = NSAppearance(named: .darkAqua)
        window.backgroundColor = NSColor(srgbRed: 0.03, green: 0.05, blue: 0.065, alpha: 1)
        window.isReleasedWhenClosed = false
        window.tabbingMode = .disallowed
        window.collectionBehavior = [.fullScreenPrimary]
        window.contentMinSize = NSSize(width: min(960, rect.width), height: min(570, rect.height))
        window.center()
        window.setFrameAutosaveName("Arcade Game Window")
        window.delegate = self
        back.title = "Library"
        back.image = NSImage(systemSymbolName: "square.grid.2x2", accessibilityDescription: nil)
        back.imagePosition = .imageLeading
        back.bezelStyle = .texturedRounded
        back.controlSize = .small
        back.target = self
        back.action = #selector(openLibrary)
        back.toolTip = "Leave this game and return to the library (⌘L)"
        back.sizeToFit()
        let accessory = NSTitlebarAccessoryViewController()
        accessory.layoutAttribute = .right
        let container = NSView(frame: NSRect(x: 0, y: 0, width: back.frame.width + 16, height: 28))
        back.setFrameOrigin(NSPoint(x: 5, y: floor((28 - back.frame.height) / 2)))
        container.addSubview(back)
        accessory.view = container
        window.addTitlebarAccessoryViewController(accessory)
    }

    func present() {
        if web == nil { mountLibrary() }
        if window.isMiniaturized { window.deminiaturize(nil) }
        window.makeKeyAndOrderFront(nil)
        if let view = web?.view, view.superview != nil { window.makeFirstResponder(view) }
    }

    @objc func openLibrary() {
        if let page = web, page.view.fullscreenState != .notInFullscreen {
            page.view.closeAllMediaPresentations { [weak self, weak page] in
                guard let self = self, let page = page, self.web === page else { return }
                page.open()
                self.present()
            }
            return
        }
        // Real navigation lets the game save on pagehide. It also preserves
        // library selection and the temporary LAN seat for this window.
        web?.open()
        present()
    }

    private func mountLibrary() {
        detach()
        let page = ArcadeWeb(routes: routes, rules: rules)
        web = page
        window.title = "Play Arcade"
        back.isHidden = true
        page.onPage = { [weak self] game in
            guard let self = self else { return }
            let names = ["crosswind": "Crosswind", "parallax": "Parallax", "afterlight": "Afterlight"]
            self.window.title = game.flatMap { names[$0.id] }.map { $0 + " · Play Arcade" } ?? "Play Arcade"
            self.back.isHidden = game == nil
        }
        page.onFailure = { [weak self] message in self?.showError(message) }
        window.contentView = page.view
        page.view.pageZoom = zoom
        page.open()
    }

    private func showError(_ message: String) {
        detach()
        let button = NSButton(title: "Open Game Library", target: self, action: #selector(openLibrary))
        let label = NSTextField(labelWithString: message)
        let stack = NSStackView(views: [label, button])
        stack.orientation = .vertical
        stack.spacing = 14
        let container = NSView()
        stack.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(stack)
        NSLayoutConstraint.activate([stack.centerXAnchor.constraint(equalTo: container.centerXAnchor),
                                     stack.centerYAnchor.constraint(equalTo: container.centerYAnchor)])
        window.contentView = container
    }

    func zoomBy(_ amount: Double) {
        zoom = amount == 0 ? 1 : min(1.5, max(0.75, zoom + amount))
        web?.view.pageZoom = zoom
    }

    func toggleFullScreen() {
        if let page = web, page.view.fullscreenState != .notInFullscreen {
            page.view.closeAllMediaPresentations(completionHandler: nil)
            return
        }
        present()
        window.toggleFullScreen(nil)
    }

    func windowWillClose(_ notification: Notification) { detach() }

    func detach() {
        web?.onPage = nil
        web?.onFailure = nil
        web?.close()
        window.contentView = nil
        web = nil
    }
}
