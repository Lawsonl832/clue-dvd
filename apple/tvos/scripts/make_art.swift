// Regenerates the Apple TV app icon and Top Shelf images in the 2006 Clue DVD Game palette.
// Run from apple/tvos:  swift scripts/make_art.swift
import AppKit
import CoreText

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let catalog = root.appendingPathComponent("Resources/Assets.xcassets")
let brand = catalog.appendingPathComponent("App Icon & Top Shelf Image.brandassets")

func rgb(_ hex: Int, _ a: CGFloat = 1) -> CGColor {
    CGColor(srgbRed: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255,
            blue: CGFloat(hex & 255) / 255, alpha: a)
}
let space = CGColorSpace(name: CGColorSpace.sRGB)!
let whiteSilver = CGGradient(colorsSpace: space, colors: [rgb(0xffffff), rgb(0xf6f1fa), rgb(0xdad2e6)] as CFArray, locations: [0, 0.65, 1])!
let jewels = [0xda3f55, 0xebc034, 0x4ca65c, 0x39b0a8, 0x4468c8, 0xd9673b]

func png(_ w: Int, _ h: Int, opaque: Bool, _ url: URL, draw: (CGContext, CGFloat, CGFloat) -> Void) {
    let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: space,
                      bitmapInfo: opaque ? CGImageAlphaInfo.noneSkipLast.rawValue : CGImageAlphaInfo.premultipliedLast.rawValue)!
    c.interpolationQuality = .high
    c.setAllowsAntialiasing(true)
    c.setShouldAntialias(true)
    draw(c, CGFloat(w), CGFloat(h))
    try! NSBitmapImageRep(cgImage: c.makeImage()!).representation(using: .png, properties: [:])!.write(to: url)
}

func drawRedMagnifyingGlass(_ c: CGContext, center: CGPoint, lensRadius: CGFloat, angleDeg: CGFloat, handleScale: CGFloat = 0.92) {
    c.saveGState()
    c.translateBy(x: center.x, y: center.y)
    c.rotate(by: angleDeg * .pi / 180)

    let rimW = lensRadius * 0.155
    let outerR = lensRadius + rimW

    // Handle + silver ferrule
    c.saveGState()
    c.setShadow(offset: CGSize(width: 0, height: -lensRadius * 0.08), blur: lensRadius * 0.16, color: rgb(0x090212, 0.75))
    let handleLen = lensRadius * 1.05 * handleScale
    let handleW = lensRadius * 0.24
    let collarRect = CGRect(x: -handleW * 0.62, y: -outerR - lensRadius * 0.14, width: handleW * 1.24, height: lensRadius * 0.20)
    let handleRect = CGRect(x: -handleW / 2, y: -outerR - handleLen, width: handleW, height: handleLen - lensRadius * 0.06)

    c.saveGState()
    c.addPath(CGPath(roundedRect: handleRect, cornerWidth: handleW * 0.48, cornerHeight: handleW * 0.48, transform: nil))
    c.clip()
    let handleGrad = CGGradient(colorsSpace: space, colors: [rgb(0x8e1222), rgb(0xd92439), rgb(0xff5a6d), rgb(0x9a1426), rgb(0x4a0812)] as CFArray,
                                locations: [0, 0.26, 0.44, 0.72, 1])!
    c.drawLinearGradient(handleGrad, start: CGPoint(x: handleRect.minX, y: 0), end: CGPoint(x: handleRect.maxX, y: 0), options: [])
    c.restoreGState()

    c.saveGState()
    c.addPath(CGPath(roundedRect: collarRect, cornerWidth: max(2, lensRadius * 0.045), cornerHeight: max(2, lensRadius * 0.045), transform: nil))
    c.clip()
    let chrome = CGGradient(colorsSpace: space, colors: [rgb(0x7c748a), rgb(0xffffff), rgb(0xd6d0e0), rgb(0x635b70)] as CFArray,
                            locations: [0, 0.35, 0.65, 1])!
    c.drawLinearGradient(chrome, start: CGPoint(x: collarRect.minX, y: 0), end: CGPoint(x: collarRect.maxX, y: 0), options: [])
    c.restoreGState()
    c.restoreGState()

    // Outer chrome bezel
    c.saveGState()
    c.setShadow(offset: CGSize(width: 0, height: -lensRadius * 0.09), blur: lensRadius * 0.2, color: rgb(0x090212, 0.8))
    c.addEllipse(in: CGRect(x: -outerR, y: -outerR, width: outerR * 2, height: outerR * 2))
    c.setFillColor(rgb(0xd4d0dc)); c.fillPath()
    c.restoreGState()

    c.saveGState()
    c.addEllipse(in: CGRect(x: -outerR, y: -outerR, width: outerR * 2, height: outerR * 2))
    c.clip()
    let rimGrad = CGGradient(colorsSpace: space, colors: [rgb(0xffffff), rgb(0xd8d2e2), rgb(0x8f87a0), rgb(0xeeeaf5), rgb(0x524961)] as CFArray,
                             locations: [0, 0.24, 0.55, 0.8, 1])!
    c.drawLinearGradient(rimGrad, start: CGPoint(x: -outerR, y: outerR), end: CGPoint(x: outerR, y: -outerR), options: [])
    c.restoreGState()

    c.setStrokeColor(rgb(0x3a0714, 0.82)); c.setLineWidth(max(1.5, rimW * 0.24))
    c.strokeEllipse(in: CGRect(x: -lensRadius - 1, y: -lensRadius - 1, width: (lensRadius + 1) * 2, height: (lensRadius + 1) * 2))

    // Ruby decoder lens interior
    c.saveGState()
    c.addEllipse(in: CGRect(x: -lensRadius, y: -lensRadius, width: lensRadius * 2, height: lensRadius * 2))
    c.clip()
    let ruby = CGGradient(colorsSpace: space, colors: [rgb(0xff5268), rgb(0xe11b34), rgb(0x9a0b22), rgb(0x560516)] as CFArray,
                          locations: [0, 0.38, 0.78, 1])!
    c.drawRadialGradient(ruby, startCenter: CGPoint(x: -lensRadius * 0.25, y: lensRadius * 0.28), startRadius: 0,
                         endCenter: .zero, endRadius: lensRadius * 1.15, options: .drawsAfterEndLocation)

    // Counter-rotated crisp grid + glowing '?' mark
    c.saveGState()
    c.rotate(by: -angleDeg * .pi / 180)
    c.setStrokeColor(rgb(0xffffff, 0.14)); c.setLineWidth(max(1, lensRadius * 0.013))
    let step = lensRadius * 0.24
    var gx = -lensRadius * 1.2
    while gx <= lensRadius * 1.2 {
        c.move(to: CGPoint(x: gx, y: -lensRadius * 1.2)); c.addLine(to: CGPoint(x: gx, y: lensRadius * 1.2))
        c.move(to: CGPoint(x: -lensRadius * 1.2, y: gx)); c.addLine(to: CGPoint(x: lensRadius * 1.2, y: gx))
        gx += step
    }
    c.strokePath()

    let qFont = CTFontCreateWithName("Futura-Bold" as CFString, lensRadius * 1.22, nil)
    let qLine = CTLineCreateWithAttributedString(NSAttributedString(string: "?", attributes: [
        NSAttributedString.Key(kCTFontAttributeName as String): qFont,
        NSAttributedString.Key(kCTForegroundColorFromContextAttributeName as String): true
    ]))
    let qW = CGFloat(CTLineGetTypographicBounds(qLine, nil, nil, nil))
    c.saveGState()
    c.setShadow(offset: .zero, blur: lensRadius * 0.12, color: rgb(0xffd6dc, 0.85))
    c.textPosition = CGPoint(x: -qW / 2, y: -lensRadius * 0.44)
    c.setFillColor(rgb(0xfff5f6, 0.96)); CTLineDraw(qLine, c)
    c.restoreGState()

    // Specular sheen
    c.beginPath()
    c.addArc(center: CGPoint(x: -lensRadius * 0.10, y: lensRadius * 0.14), radius: lensRadius * 0.86,
             startAngle: .pi * 0.18, endAngle: .pi * 0.88, clockwise: false)
    c.addArc(center: CGPoint(x: -lensRadius * 0.04, y: -lensRadius * 0.14), radius: lensRadius * 0.90,
             startAngle: .pi * 0.82, endAngle: .pi * 0.24, clockwise: true)
    c.closePath()
    c.clip()
    let sheen = CGGradient(colorsSpace: space, colors: [rgb(0xffffff, 0.50), rgb(0xffffff, 0.04)] as CFArray, locations: [0, 1])!
    c.drawLinearGradient(sheen, start: CGPoint(x: 0, y: lensRadius), end: CGPoint(x: 0, y: 0), options: [])
    c.restoreGState()

    c.setStrokeColor(rgb(0xff9aa8, 0.45)); c.setLineWidth(max(1.5, lensRadius * 0.028))
    c.addArc(center: .zero, radius: lensRadius - max(1.5, lensRadius * 0.028), startAngle: -.pi * 0.82, endAngle: -.pi * 0.18, clockwise: false)
    c.strokePath()
    c.restoreGState()
    c.restoreGState()
}

func drawText(_ c: CGContext, _ s: String, fontName: String, size: CGFloat, tracking: CGFloat,
              x: CGFloat, y: CGFloat, centered: Bool = false, color: CGColor, gradient: CGGradient? = nil) {
    let font = CTFontCreateWithName(fontName as CFString, size, nil)
    let line = CTLineCreateWithAttributedString(NSAttributedString(string: s, attributes: [
        NSAttributedString.Key(kCTFontAttributeName as String): font,
        NSAttributedString.Key(kCTKernAttributeName as String): tracking,
        NSAttributedString.Key(kCTForegroundColorFromContextAttributeName as String): true
    ]))
    let w = CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil)) - tracking
    let drawX = centered ? (x - w / 2) : x
    c.saveGState()
    c.setShadow(offset: CGSize(width: 0, height: -size * 0.05), blur: size * 0.14, color: rgb(0x0b0214, 0.72))
    if let gradient {
        c.beginTransparencyLayer(auxiliaryInfo: nil)
        c.textPosition = CGPoint(x: drawX, y: y)
        c.setTextDrawingMode(.clip); CTLineDraw(line, c)
        c.drawLinearGradient(gradient, start: CGPoint(x: 0, y: y + size * 0.85), end: CGPoint(x: 0, y: y - size * 0.05), options: [])
        c.endTransparencyLayer()
    } else {
        c.textPosition = CGPoint(x: drawX, y: y)
        c.setFillColor(color); CTLineDraw(line, c)
    }
    c.restoreGState()
}

func background(_ c: CGContext, _ w: CGFloat, _ h: CGFloat) {
    // Full-bleed 2006 Clue DVD royal purple radial field (tvOS applies the rounded-rect mask & bevel itself)
    let bg = CGGradient(colorsSpace: space, colors: [rgb(0xa843c4), rgb(0x752396), rgb(0x42105c), rgb(0x230736)] as CFArray,
                        locations: [0, 0.38, 0.78, 1])!
    c.drawRadialGradient(bg, startCenter: CGPoint(x: w * 0.5, y: h * 0.56), startRadius: 0,
                         endCenter: CGPoint(x: w * 0.5, y: h * 0.5), endRadius: max(w, h) * 0.62,
                         options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])

    // Subtle Art Deco sunburst light rays extending full-bleed to the icon edges
    let rayRadius = max(w, h) * 1.15
    for i in 0..<14 {
        let a = CGFloat(i) * (.pi * 2 / 14)
        c.beginPath()
        c.move(to: CGPoint(x: w * 0.5, y: h * 0.5))
        c.addLine(to: CGPoint(x: w * 0.5 + cos(a) * rayRadius, y: h * 0.5 + sin(a) * rayRadius))
        c.addLine(to: CGPoint(x: w * 0.5 + cos(a + 0.10) * rayRadius, y: h * 0.5 + sin(a + 0.10) * rayRadius))
        c.closePath()
        c.setFillColor(rgb(0xffffff, 0.045))
        c.fillPath()
    }

    // Suspect jewel accent stripe along bottom inside tvOS safe zone
    let stripeW = min(w * 0.62, h * 1.38)
    let stripeH = max(6, h * 0.026)
    let stripeX = (w - stripeW) / 2
    let stripeY = h * 0.075
    let segW = stripeW / CGFloat(jewels.count)
    let gap = max(2, h * 0.009)
    for (idx, hex) in jewels.enumerated() {
        let r = CGRect(x: stripeX + CGFloat(idx) * segW + gap / 2, y: stripeY, width: segW - gap, height: stripeH)
        c.addPath(CGPath(roundedRect: r, cornerWidth: stripeH * 0.35, cornerHeight: stripeH * 0.35, transform: nil))
        c.setFillColor(rgb(hex, 0.95)); c.fillPath()
    }
}

/// Ruby magnifying glass beside bold white CLUE + gold DVD lockup on a transparent front parallax layer.
func mark(_ c: CGContext, _ w: CGFloat, _ h: CGFloat) {
    let isWide = (w / h) > 2.2
    let lensR = isWide ? h * 0.245 : h * 0.245
    let wordSize = isWide ? h * 0.37 : h * 0.355
    let dvdSize = isWide ? wordSize * 0.25 : wordSize * 0.305
    let subtitle = isWide ? "DVD GAME · TUDOR MANSION" : "DVD GAME"

    let clueFont = CTFontCreateWithName("Futura-Bold" as CFString, wordSize, nil)
    let clueLine = CTLineCreateWithAttributedString(NSAttributedString(string: "CLUE", attributes: [
        NSAttributedString.Key(kCTFontAttributeName as String): clueFont,
        NSAttributedString.Key(kCTKernAttributeName as String): -wordSize * 0.02,
    ]))
    let clueW = CGFloat(CTLineGetTypographicBounds(clueLine, nil, nil, nil))

    let subFont = CTFontCreateWithName("AvenirNext-HeavyItalic" as CFString, dvdSize, nil)
    let subLine = CTLineCreateWithAttributedString(NSAttributedString(string: subtitle, attributes: [
        NSAttributedString.Key(kCTFontAttributeName as String): subFont,
        NSAttributedString.Key(kCTKernAttributeName as String): dvdSize * 0.08,
    ]))
    let subW = CGFloat(CTLineGetTypographicBounds(subLine, nil, nil, nil))
    let textBlockW = max(clueW, subW)

    let glassSpan = lensR * 2.35
    let gap = h * 0.11
    let totalW = glassSpan + gap + textBlockW
    let startX = (w - totalW) / 2

    let glassCenter = CGPoint(x: startX + lensR * 1.12, y: h * 0.565)
    drawRedMagnifyingGlass(c, center: glassCenter, lensRadius: lensR, angleDeg: 34, handleScale: 0.88)

    let textLeft = startX + glassSpan + gap
    let clueY = h * 0.44
    drawText(c, "CLUE", fontName: "Futura-Bold", size: wordSize, tracking: -wordSize * 0.02,
             x: textLeft, y: clueY, color: rgb(0xffffff), gradient: whiteSilver)
    drawText(c, subtitle,
             fontName: "AvenirNext-HeavyItalic", size: dvdSize,
             tracking: dvdSize * 0.08,
             x: textLeft + clueW * 0.015, y: clueY - dvdSize * 1.36, color: rgb(0xf7e07f))
}

let info = ["author": "xcode", "version": 1] as [String: Any]
func folder(_ url: URL, _ extra: [String: Any] = [:]) {
    try! FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    var body = extra; body["info"] = info
    try! JSONSerialization.data(withJSONObject: body, options: [.prettyPrinted, .sortedKeys])
        .write(to: url.appendingPathComponent("Contents.json"))
}
func imageSet(_ url: URL, _ width: Int, _ height: Int, scales: [Int], opaque: Bool, draw: (CGContext, CGFloat, CGFloat) -> Void) {
    folder(url, ["images": scales.map { ["idiom": "tv", "filename": "art@\($0)x.png", "scale": "\($0)x"] }])
    for s in scales { png(width * s, height * s, opaque: opaque, url.appendingPathComponent("art@\(s)x.png"), draw: draw) }
}
func iconStack(_ name: String, _ width: Int, _ height: Int, scales: [Int]) {
    let stack = brand.appendingPathComponent("\(name).imagestack")
    folder(stack, ["layers": [["filename": "Front.imagestacklayer"], ["filename": "Back.imagestacklayer"]]])
    for (layer, opaque, draw) in [("Front", false, mark), ("Back", true, background)] {
        let url = stack.appendingPathComponent("\(layer).imagestacklayer")
        folder(url)
        imageSet(url.appendingPathComponent("Content.imageset"), width, height, scales: scales, opaque: opaque, draw: draw)
    }
}

folder(catalog)
folder(brand, ["assets": [
    ["filename": "App Icon - App Store.imagestack", "idiom": "tv", "role": "primary-app-icon", "size": "1280x768"],
    ["filename": "App Icon.imagestack", "idiom": "tv", "role": "primary-app-icon", "size": "400x240"],
    ["filename": "Top Shelf Image Wide.imageset", "idiom": "tv", "role": "top-shelf-image-wide", "size": "2320x720"],
    ["filename": "Top Shelf Image.imageset", "idiom": "tv", "role": "top-shelf-image", "size": "1920x720"]
]])
iconStack("App Icon - App Store", 1280, 768, scales: [1])
iconStack("App Icon", 400, 240, scales: [1, 2])
for (name, width) in [("Top Shelf Image", 1920), ("Top Shelf Image Wide", 2320)] {
    imageSet(brand.appendingPathComponent("\(name).imageset"), width, 720, scales: [1, 2], opaque: true) { c, w, h in
        background(c, w, h); mark(c, w, h)
    }
}
print("art written")
