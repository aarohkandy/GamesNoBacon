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

private func runtime() -> Process {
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

private func libraryStartup(_ message: String) -> (address: URL, started: Bool)? {
    let fields = message.split(separator: " ")
    guard fields.count == 2, fields[0] == "READY" || fields[0] == "REUSED",
          let port = UInt16(fields[1]), port > 1024,
          let address = URL(string: "http://localhost:\(port)/") else { return nil }
    return (address, fields[0] == "READY")
}

private final class Arcade: NSObject, NSApplicationDelegate {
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
        add("Open Game Library", #selector(openLibrary), "o")
        add("Show Logs", #selector(showLogs), "")
        menu.addItem(.separator())
        add("Quit Play Arcade", #selector(quit), "q")
        return menu
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let main = NSMenu()
        let root = main.addItem(withTitle: "Play Arcade", action: nil, keyEquivalent: "")
        root.submenu = menu()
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
                self.openLibrary()
            }
        }
    }

    @objc private func openLibrary() {
        guard ready, let library = library else { return }
        let workspace = NSWorkspace.shared
        if let chrome = workspace.urlForApplication(withBundleIdentifier: "com.google.Chrome") {
            workspace.open([library], withApplicationAt: chrome, configuration: .init()) { [weak self] _, error in
                if error != nil, self != nil { workspace.open(library) }
            }
        } else { workspace.open(library) }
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
        if alert.runModal() == .alertSecondButtonReturn { showLogs() }
        quit()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        openLibrary()
        return false
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard let child = child, child.isRunning else { return .terminateNow }
        quitting = true
        control.fileHandleForWriting.closeFile()
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) {
            if child.isRunning { child.terminate() }
        }
        return .terminateLater
    }
}

if CommandLine.arguments.count == 3 && CommandLine.arguments[1] == "--iconset" {
    try writeIcons(to: URL(fileURLWithPath: CommandLine.arguments[2]))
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
