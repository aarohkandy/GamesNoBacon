import AppKit
import WebKit

// Run explicitly through launcher/one-browser.py. A detached web view needs
// no NSWindow, Dock presence, permission prompt, or app activation.
@MainActor
func checkWebKit() -> Never {
    let app = NSApplication.shared
    if app.activationPolicy() != .prohibited { app.setActivationPolicy(.prohibited) }
    guard app.activationPolicy() == .prohibited else {
        print("WebKit check stopped before rendering. App activation is possible.")
        exit(1)
    }
    Task { @MainActor in
        do {
            try await verifyWebKit(Array(CommandLine.arguments.dropFirst(2)))
            exit(0)
        } catch {
            print("WebKit check failed. " + error.localizedDescription)
            exit(1)
        }
    }
    RunLoop.main.run()
    exit(1)
}

@MainActor
private func verifyWebKit(_ arguments: [String]) async throws {
    let helper = runtime()
    let control = Pipe()
    let address: URL
    defer {
        if helper.isRunning {
            control.fileHandleForWriting.closeFile()
            helper.waitUntilExit()
        }
    }
    if arguments.isEmpty || (arguments.first == "--fixture" && arguments.count == 2) {
        helper.arguments?.append("--check-runtime")
        let reply = Pipe()
        helper.standardInput = control
        helper.standardOutput = reply
        try helper.run()
        let status = String(decoding: reply.fileHandleForReading.availableData, as: UTF8.self)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        guard let startup = libraryStartup(status), startup.started else { throw URLError(.cannotConnectToHost) }
        address = startup.address
    } else {
        guard arguments.count <= 2, var url = URL(string: arguments[0]) else { throw URLError(.badURL) }
        if url.path.isEmpty { url.appendPathComponent("") }
        address = url
    }

    let routes = try await ArcadeRoutes.discover(address, checking: true)
    let rules = try await routes.contentRules()
    let web = ArcadeWeb(routes: routes, rules: rules)
    defer { web.close() }
    let page = web.view
    await page.setAllMediaPlaybackSuspended(true)
    web.open()
    for _ in 0..<180 {
        if web.loaded || web.failed { break }
        try await Task.sleep(nanoseconds: 100_000_000)
    }
    guard web.loaded, !web.failed, page.url == address else { throw URLError(.cannotLoadFromNetwork) }

    let probe = """
    (() => {
        const tiles = [...document.querySelectorAll('.tile img')]
        return tiles.length === 3 && tiles.every(img => img.complete && img.naturalWidth > 0) &&
            document.fonts.status === 'loaded' && document.querySelector('#launch')?.disabled === false
    })()
    """
    var ready = false
    for _ in 0..<90 {
        if try await page.evaluateJavaScript(probe) as? Bool == true { ready = true; break }
        try await Task.sleep(nanoseconds: 100_000_000)
    }
    let capabilities = try await page.evaluateJavaScript("""
    JSON.stringify({
        title: document.title, cards: document.querySelectorAll('.tile').length,
        webgl2: !!document.createElement('canvas').getContext('webgl2'),
        pointerLock: typeof Element.prototype.requestPointerLock === 'function'
    })
    """)
    print("Detached WebKit", capabilities as? String ?? "unknown")
    guard ready, page.window == nil, !NSApp.windows.contains(where: { $0.isVisible }),
          page.cameraCaptureState == .none, page.microphoneCaptureState == .none else {
        throw URLError(.cannotDecodeContentData)
    }
    let config = WKSnapshotConfiguration()
    config.afterScreenUpdates = false
    let image = try await page.takeSnapshot(configuration: config)
    guard let bytes = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data: bytes),
          let png = bitmap.representation(using: .png, properties: [:]), png.count > 12000 else {
        throw URLError(.zeroByteResource)
    }
    if arguments.count == 2 {
        let directory = URL(fileURLWithPath: arguments[1], isDirectory: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try png.write(to: directory.appendingPathComponent("webkit-library.png"), options: .withoutOverwriting)
    }
    print("Library rendered at \(bitmap.pixelsWide) × \(bitmap.pixelsHigh), \(png.count) PNG bytes. No visible windows.")
}
