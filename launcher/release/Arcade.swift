import AppKit
import Foundation

private func rgb(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat) -> NSColor {
    NSColor(srgbRed: r / 255, green: g / 255, blue: b / 255, alpha: 1)
}

// The library's three-trail monogram, in its original 44 × 36 coordinate space.
private func monogram(_ box: NSRect) -> NSBezierPath {
    let shape = NSBezierPath()
    let pieces: [[(CGFloat, CGFloat)]] = [
        [(0,34),(17,3),(26,3),(9,34)],
        [(15,34),(27.4,11),(31.9,19.2),(24,34)],
        [(30,34),(35.1,24.7),(40.1,34)]
    ]
    for piece in pieces {
        for (index, point) in piece.enumerated() {
            let p = NSPoint(x: box.minX + point.0 / 40.1 * box.width,
                            y: box.minY + (34 - point.1) / 31 * box.height)
            if index == 0 { shape.move(to: p) } else { shape.line(to: p) }
        }
        shape.close()
    }
    return shape
}

private func writeIcons(to folder: URL) throws {
    for base in [16, 32, 128, 256, 512] {
        for scale in [1, 2] {
            let pixels = base * scale
            let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels,
                bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
            NSGraphicsContext.saveGraphicsState()
            let context = NSGraphicsContext(bitmapImageRep: bitmap)!
            NSGraphicsContext.current = context
            let unit = CGFloat(pixels) / 1024
            context.cgContext.scaleBy(x: unit, y: unit)
            let plate = NSBezierPath(roundedRect: NSRect(x: 89, y: 89, width: 846, height: 846), xRadius: 196, yRadius: 196)
            NSGraphicsContext.saveGraphicsState()
            let shadow = NSShadow()
            shadow.shadowColor = NSColor.black.withAlphaComponent(0.38)
            shadow.shadowOffset = NSSize(width: 0, height: -13 * unit)
            shadow.shadowBlurRadius = 25 * unit
            shadow.set()
            rgb(9, 16, 25).setFill()
            plate.fill()
            NSGraphicsContext.restoreGraphicsState()
            NSGradient(colors: [rgb(6, 13, 26), rgb(12, 33, 44), rgb(45, 85, 91)])!.draw(in: plate, angle: 71)
            NSColor.white.withAlphaComponent(0.20).setStroke()
            plate.lineWidth = 5
            plate.stroke()
            let glyph = monogram(NSRect(x: 214, y: 299, width: 596, height: 462))
            NSGraphicsContext.saveGraphicsState()
            let glow = NSShadow()
            glow.shadowColor = rgb(31, 245, 193).withAlphaComponent(0.38)
            glow.shadowBlurRadius = 42 * unit
            glow.shadowOffset = .zero
            glow.set()
            rgb(85, 235, 208).setFill()
            glyph.fill()
            NSGraphicsContext.restoreGraphicsState()
            NSGradient(colors: [rgb(34, 214, 187), rgb(147, 252, 228), rgb(217, 255, 247)])!.draw(in: glyph, angle: 80)
            NSGraphicsContext.restoreGraphicsState()
            let name = "icon_\(base)x\(base)" + (scale == 2 ? "@2x.png" : ".png")
            try bitmap.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(name))
        }
    }
}

func runtime() -> Process {
    let contents = Bundle.main.bundleURL.appendingPathComponent("Contents")
    let server = contents.appendingPathComponent("Resources/Suite/launcher/arcade.mjs")
    let process = Process()
    process.executableURL = contents.appendingPathComponent("Helpers/node")
    process.currentDirectoryURL = server.deletingLastPathComponent()
    process.arguments = [server.path]
    process.environment = ["PATH": "/usr/bin:/bin:/usr/sbin:/sbin",
                           "HOME": FileManager.default.homeDirectoryForCurrentUser.path,
                           "TMPDIR": NSTemporaryDirectory()]
    return process
}

func libraryStartup(_ message: String) -> (address: URL, started: Bool)? {
    let fields = message.split(separator: " ")
    guard fields.count == 2, fields[0] == "READY" || fields[0] == "REUSED",
          let port = UInt16(fields[1]), port > 1024,
          let address = URL(string: "http://localhost:\(port)/") else { return nil }
    return (address, fields[0] == "READY")
}

@MainActor
private final class Arcade: NSObject, NSApplicationDelegate {
    private var gameWindow: ArcadeWindow?
    private var library: URL?
    private let logs = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Logs/Play Arcade")
    private var status: NSStatusItem?
    private var stateItem: NSMenuItem?
    private var child: Process?
    private let control = Pipe()
    private var ready = false
    private var quitting = false
    private var warned = false

    private func menu() -> NSMenu {
        let menu = NSMenu()
        func add(_ title: String, _ selector: Selector, _ key: String) {
            let item = menu.addItem(withTitle: title, action: selector, keyEquivalent: key)
            item.target = self
        }
        add("Show Play Arcade", #selector(present), "o")
        add("Game Library", #selector(openLibrary), "l")
        add("Open Library in Browser", #selector(openBrowser), "")
        menu.addItem(.separator())
        add("Show Logs", #selector(showLogs), "")
        menu.addItem(.separator())
        add("Quit Play Arcade", #selector(quit), "q")
        return menu
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let main = NSMenu()
        let root = main.addItem(withTitle: "Play Arcade", action: nil, keyEquivalent: "")
        root.submenu = menu()
        let edit = NSMenu(title: "Edit")
        main.addItem(withTitle: edit.title, action: nil, keyEquivalent: "").submenu = edit
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        let view = NSMenu(title: "View")
        main.addItem(withTitle: view.title, action: nil, keyEquivalent: "").submenu = view
        for (label, key, action) in [("Zoom In", "+", #selector(zoomIn)),
                                     ("Zoom Out", "-", #selector(zoomOut)),
                                     ("Actual Size", "0", #selector(actualSize))] {
            view.addItem(withTitle: label, action: action, keyEquivalent: key).target = self
        }
        view.addItem(.separator())
        let fullscreen = view.addItem(withTitle: "Toggle Full Screen", action: #selector(toggleFullScreen), keyEquivalent: "f")
        fullscreen.target = self
        fullscreen.keyEquivalentModifierMask = [.command, .control]
        let windows = NSMenu(title: "Window")
        main.addItem(withTitle: windows.title, action: nil, keyEquivalent: "").submenu = windows
        windows.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windows.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.windowsMenu = windows
        NSApp.mainMenu = main
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        let badge = NSImage(size: NSSize(width: 20, height: 17), flipped: false) { rect in
            NSColor.black.setFill()
            monogram(rect.insetBy(dx: 1, dy: 1)).fill()
            return true
        }
        badge.isTemplate = true
        item.button?.image = badge
        item.button?.toolTip = "Play Arcade"
        status = item
        let actions = menu()
        let state = actions.insertItem(withTitle: "Starting Arcade…", action: nil, keyEquivalent: "", at: 0)
        stateItem = state
        actions.insertItem(.separator(), at: 1)
        item.menu = actions
        do {
            try start()
        } catch {
            fail(error.localizedDescription)
        }
    }

    private func start() throws {
        try FileManager.default.createDirectory(at: logs, withIntermediateDirectories: true)
        let logURL = logs.appendingPathComponent("launcher.log")
        try Data().write(to: logURL)
        let output = Pipe()
        let process = runtime()
        process.standardInput = control
        process.standardOutput = output
        process.standardError = try FileHandle(forWritingTo: logURL)
        process.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if self.quitting { NSApp.reply(toApplicationShouldTerminate: true) }
                else if self.ready { self.fail("The game library stopped unexpectedly. Check launcher.log and reopen Play Arcade.") }
            }
        }
        try process.run()
        child = process
        DispatchQueue.global().async {
            let data = output.fileHandleForReading.availableData
            let message = String(decoding: data, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
            DispatchQueue.main.async {
                guard !self.quitting else { return }
                guard let startup = libraryStartup(message) else {
                    self.fail(message.hasPrefix("ERROR ") ? String(message.dropFirst(6)) : "The library could not start. See launcher.log in ~/Library/Logs/Play Arcade.")
                    return
                }
                self.library = startup.address
                self.ready = true
                self.stateItem?.title = startup.started ? "Arcade is running" : "Using an existing library"
                Task { await self.openNativeWindow(startup.address) }
            }
        }
    }

    private func openNativeWindow(_ address: URL) async {
        do {
            let routes = try await ArcadeRoutes.discover(address, checking: false)
            let rules = try await routes.contentRules()
            guard !quitting else { return }
            gameWindow = ArcadeWindow(routes: routes, rules: rules)
            present()
        } catch {
            fail("The native game view could not load. " + error.localizedDescription)
        }
    }

    @objc private func present() { gameWindow?.present() }
    @objc private func openLibrary() { gameWindow?.openLibrary() }
    @objc private func zoomIn() { gameWindow?.zoomBy(0.1) }
    @objc private func zoomOut() { gameWindow?.zoomBy(-0.1) }
    @objc private func actualSize() { gameWindow?.zoomBy(0) }
    @objc private func toggleFullScreen() { gameWindow?.toggleFullScreen() }

    @objc private func openBrowser() {
        guard ready, let library = library else { return }
        NSWorkspace.shared.open(library)
    }

    @objc private func showLogs() { NSWorkspace.shared.open(logs) }
    @objc private func quit() { NSApp.terminate(nil) }

    private func fail(_ message: String) {
        guard !warned else { return }
        warned = true
        let alert = NSAlert()
        alert.messageText = "Play Arcade couldn’t open"
        alert.informativeText = message
        alert.addButton(withTitle: "Quit")
        alert.addButton(withTitle: "Show Logs")
        if ready && child?.isRunning == true { alert.addButton(withTitle: "Open Library in Browser") }
        let result = alert.runModal()
        if result == .alertThirdButtonReturn { openBrowser(); return }
        if result == .alertSecondButtonReturn { showLogs() }
        quit()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        present()
        return false
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        quitting = true
        gameWindow?.detach()
        guard let child = child, child.isRunning else { return .terminateNow }
        control.fileHandleForWriting.closeFile()
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) {
            if child.isRunning { child.terminate() }
        }
        return .terminateLater
    }
}

@main
struct PlayArcade {
    @MainActor static func main() throws {
        if CommandLine.arguments.count == 3 && CommandLine.arguments[1] == "--iconset" {
            try writeIcons(to: URL(fileURLWithPath: CommandLine.arguments[2]))
        } else if CommandLine.arguments.contains("--check-webkit") {
            checkWebKit()
        } else if CommandLine.arguments.contains("--check-runtime") {
            // Exercise the native controller's exact helper path and pipe without a GUI.
            let process = runtime()
            process.arguments?.append(contentsOf: CommandLine.arguments.dropFirst())
            let input = Pipe()
            let output = Pipe()
            process.standardInput = input
            process.standardOutput = output
            try process.run()
            let status = String(decoding: output.fileHandleForReading.availableData, as: UTF8.self)
                .trimmingCharacters(in: .whitespacesAndNewlines)
            input.fileHandleForWriting.closeFile()
            process.waitUntilExit()
            guard process.terminationStatus == 0, let startup = libraryStartup(status),
                  startup.started || CommandLine.arguments.count == 4 else {
                print("Native runtime failed: " + status)
                exit(1)
            }
            print(status)
        } else {
            let app = NSApplication.shared
            let delegate = Arcade()
            app.setActivationPolicy(.regular)
            app.delegate = delegate
            withExtendedLifetime(delegate) { app.run() }
        }
    }
}
