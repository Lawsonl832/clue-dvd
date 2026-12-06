// Regenerates the app icon and launch mark from repo art.
// Run from apple/ios:  swift tools/make_art.swift
import AppKit
import CoreText
import ImageIO

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let assets = root.appendingPathComponent("Clue/Assets.xcassets")
let glassURL = root.appendingPathComponent("../../public/images/Card Icon Assets/Magnifying_glass.svg.png")
CTFontManagerRegisterFontsForURL(root.appendingPathComponent("Clue/Fonts/Cinzel.ttf") as CFURL, .process, nil)

func rgb(_ hex: Int, _ a: CGFloat = 1) -> CGColor {
    CGColor(srgbRed: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255,
            blue: CGFloat(hex & 255) / 255, alpha: a)
}
let space = CGColorSpace(name: CGColorSpace.sRGB)!
let gold = CGGradient(colorsSpace: space, colors: [rgb(0xfff5d4), rgb(0xedd585), rgb(0xc69b2e)] as CFArray, locations: [0, 0.5, 1])!

func context(_ w: Int, _ h: Int, opaque: Bool) -> CGContext {
    CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: space,
              bitmapInfo: opaque ? CGImageAlphaInfo.noneSkipLast.rawValue : CGImageAlphaInfo.premultipliedLast.rawValue)!
}
func write(_ c: CGContext, _ url: URL) {
    let rep = NSBitmapImageRep(cgImage: c.makeImage()!)
    try! rep.representation(using: .png, properties: [:])!.write(to: url)
}
func diamond(_ c: CGContext, _ p: CGPoint, _ r: CGFloat) {
    c.beginPath()
    c.move(to: CGPoint(x: p.x, y: p.y + r)); c.addLine(to: CGPoint(x: p.x + r, y: p.y))
    c.addLine(to: CGPoint(x: p.x, y: p.y - r)); c.addLine(to: CGPoint(x: p.x - r, y: p.y))
    c.closePath(); c.setFillColor(rgb(0xd4af37)); c.fillPath()
}
/// Centered text; `y` is the baseline. Returns nothing.
func text(_ c: CGContext, _ s: String, fontName: String, size: CGFloat, tracking: CGFloat, centerX: CGFloat, y: CGFloat, color: CGColor?) {
    let font = CTFontCreateWithName(fontName as CFString, size, nil)
    let line = CTLineCreateWithAttributedString(NSAttributedString(string: s, attributes: [
        NSAttributedString.Key(kCTFontAttributeName as String): font,
        NSAttributedString.Key(kCTKernAttributeName as String): tracking,
        NSAttributedString.Key(kCTForegroundColorFromContextAttributeName as String): true
    ]))
    let width = CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil)) - tracking
    c.saveGState()
    c.textPosition = CGPoint(x: centerX - width / 2, y: y)
    if let color { c.setFillColor(color); CTLineDraw(line, c) }
    else {
        c.setTextDrawingMode(.clip); CTLineDraw(line, c)
        c.drawLinearGradient(gold, start: CGPoint(x: 0, y: y + size * 0.75), end: CGPoint(x: 0, y: y), options: [])
    }
    c.restoreGState()
}

// App icon: 2006 Clue DVD Game royal purple, bold CLUE DVD wordmark, ruby red decoder magnifying glass,
// and suspect jewel accent stripe — zoomed full-bleed so the OS squircle mask IS the app border
// (matches docs/digital/icons/option1-royal-card-lens.png).
if !CommandLine.arguments.contains("--launch-only") {
    let n = 1024
    let c = context(n, n, opaque: true)
    c.interpolationQuality = .high
    c.setAllowsAntialiasing(true)
    c.setShouldAntialias(true)

    // Zoom the exact interior of Option 1's rounded-square frame (900x900 centered in 1024x1024)
    // to fill the entire 1024x1024 canvas edge-to-edge with zero outer margin or second outline.
    let frameScale: CGFloat = 1024.0 / 900.0
    c.saveGState()
    c.translateBy(x: 512, y: 512)
    c.scaleBy(x: frameScale, y: frameScale)
    c.translateBy(x: -512, y: -512)

    let bg = CGGradient(colorsSpace: space, colors: [rgb(0xa843c4), rgb(0x752396), rgb(0x42105c), rgb(0x230736)] as CFArray,
                        locations: [0, 0.38, 0.78, 1])!
    c.drawRadialGradient(bg, startCenter: CGPoint(x: 512, y: 610), startRadius: 0,
                         endCenter: CGPoint(x: 512, y: 512), endRadius: 720, options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])

    // Subtle Art Deco sunburst light rays
    for i in 0..<12 {
        let a = CGFloat(i) * (.pi * 2 / 12)
        c.beginPath()
        c.move(to: CGPoint(x: 512, y: 490))
        c.addLine(to: CGPoint(x: 512 + cos(a) * 900, y: 490 + sin(a) * 900))
        c.addLine(to: CGPoint(x: 512 + cos(a + 0.12) * 900, y: 490 + sin(a + 0.12) * 900))
        c.closePath()
        c.setFillColor(rgb(0xffffff, 0.045))
        c.fillPath()
    }

    // Suspect jewel accent bar along bottom (inside the iOS squircle safe zone)
    let jewels = [0xda3f55, 0xebc034, 0x4ca65c, 0x39b0a8, 0x4468c8, 0xd9673b]
    let stripeW: CGFloat = 560, stripeX = (1024 - stripeW) / 2, segW = stripeW / CGFloat(jewels.count)
    for (idx, hex) in jewels.enumerated() {
        let r = CGRect(x: stripeX + CGFloat(idx) * segW + 4, y: 112, width: segW - 8, height: 18)
        c.addPath(CGPath(roundedRect: r, cornerWidth: 6, cornerHeight: 6, transform: nil))
        c.setFillColor(rgb(hex, 0.95)); c.fillPath()
    }

    // Sculpted ruby-red decoder magnifying glass
    do {
        let center = CGPoint(x: 472, y: 478)
        let lensRadius: CGFloat = 176
        let angleDeg: CGFloat = 34
        let rimW = lensRadius * 0.155
        let outerR = lensRadius + rimW

        c.saveGState()
        c.translateBy(x: center.x, y: center.y)
        c.rotate(by: angleDeg * .pi / 180)

        // Handle + silver ferrule
        c.saveGState()
        c.setShadow(offset: CGSize(width: 0, height: -14), blur: 28, color: rgb(0x090212, 0.75))
        let handleLen = lensRadius * 1.05 * 0.92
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
        c.addPath(CGPath(roundedRect: collarRect, cornerWidth: 8, cornerHeight: 8, transform: nil))
        c.clip()
        let chrome = CGGradient(colorsSpace: space, colors: [rgb(0x7c748a), rgb(0xffffff), rgb(0xd6d0e0), rgb(0x635b70)] as CFArray,
                                locations: [0, 0.35, 0.65, 1])!
        c.drawLinearGradient(chrome, start: CGPoint(x: collarRect.minX, y: 0), end: CGPoint(x: collarRect.maxX, y: 0), options: [])
        c.restoreGState()
        c.restoreGState()

        // Outer metallic chrome rim
        c.saveGState()
        c.setShadow(offset: CGSize(width: 0, height: -16), blur: 34, color: rgb(0x090212, 0.8))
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

        c.setStrokeColor(rgb(0x3a0714, 0.82)); c.setLineWidth(rimW * 0.24)
        c.strokeEllipse(in: CGRect(x: -lensRadius - 2, y: -lensRadius - 2, width: (lensRadius + 2) * 2, height: (lensRadius + 2) * 2))

        // Ruby decoder lens interior
        c.saveGState()
        c.addEllipse(in: CGRect(x: -lensRadius, y: -lensRadius, width: lensRadius * 2, height: lensRadius * 2))
        c.clip()
        let ruby = CGGradient(colorsSpace: space, colors: [rgb(0xff5268), rgb(0xe11b34), rgb(0x9a0b22), rgb(0x560516)] as CFArray,
                              locations: [0, 0.38, 0.78, 1])!
        c.drawRadialGradient(ruby, startCenter: CGPoint(x: -lensRadius * 0.25, y: lensRadius * 0.28), startRadius: 0,
                             endCenter: .zero, endRadius: lensRadius * 1.15, options: .drawsAfterEndLocation)

        // Upright grid + glowing '?' clue reveal
        c.saveGState()
        c.rotate(by: -angleDeg * .pi / 180)
        c.setStrokeColor(rgb(0xffffff, 0.14)); c.setLineWidth(2.2)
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
        c.setShadow(offset: .zero, blur: 20, color: rgb(0xffd6dc, 0.85))
        c.textPosition = CGPoint(x: -qW / 2, y: -lensRadius * 0.44)
        c.setFillColor(rgb(0xfff5f6, 0.96)); CTLineDraw(qLine, c)
        c.restoreGState()

        // Curved glass reflection sheen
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

        c.setStrokeColor(rgb(0xff9aa8, 0.45)); c.setLineWidth(5)
        c.addArc(center: .zero, radius: lensRadius - 5, startAngle: -.pi * 0.82, endAngle: -.pi * 0.18, clockwise: false)
        c.strokePath()
        c.restoreGState()
        c.restoreGState()
    }

    func drawIconWord(_ s: String, fontName: String, size: CGFloat, tracking: CGFloat, centerX: CGFloat, y: CGFloat,
                      fill: CGColor, gradient: CGGradient? = nil) {
        let font = CTFontCreateWithName(fontName as CFString, size, nil)
        let line = CTLineCreateWithAttributedString(NSAttributedString(string: s, attributes: [
            NSAttributedString.Key(kCTFontAttributeName as String): font,
            NSAttributedString.Key(kCTKernAttributeName as String): tracking,
            NSAttributedString.Key(kCTForegroundColorFromContextAttributeName as String): true
        ]))
        let w = CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil)) - tracking
        c.saveGState()
        c.setShadow(offset: CGSize(width: 0, height: -size * 0.05), blur: size * 0.14, color: rgb(0x0b0214, 0.72))
        if let gradient {
            c.beginTransparencyLayer(auxiliaryInfo: nil)
            c.textPosition = CGPoint(x: centerX - w / 2, y: y)
            c.setTextDrawingMode(.clip); CTLineDraw(line, c)
            c.drawLinearGradient(gradient, start: CGPoint(x: 0, y: y + size * 0.85), end: CGPoint(x: 0, y: y - size * 0.05), options: [])
            c.endTransparencyLayer()
        } else {
            c.textPosition = CGPoint(x: centerX - w / 2, y: y)
            c.setFillColor(fill); CTLineDraw(line, c)
        }
        c.restoreGState()
    }

    let whiteSilver = CGGradient(colorsSpace: space, colors: [rgb(0xffffff), rgb(0xf6f1fa), rgb(0xdad2e6)] as CFArray, locations: [0, 0.65, 1])!
    drawIconWord("CLUE", fontName: "Futura-Bold", size: 220, tracking: -4, centerX: 512, y: 742, fill: rgb(0xffffff), gradient: whiteSilver)
    drawIconWord("DVD", fontName: "AvenirNext-HeavyItalic", size: 68, tracking: 6, centerX: 746, y: 678, fill: rgb(0xf7e07f))
    c.restoreGState()
    write(c, assets.appendingPathComponent("AppIcon.appiconset/AppIcon.png"))
}

/// Grayscale mask (white = paint) from the black-on-transparent glass art.
func alphaMask(_ image: CGImage) -> CGImage {
    let w = image.width, h = image.height
    let a = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: space,
                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    a.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
    let src = a.data!.assumingMemoryBound(to: UInt8.self)
    var gray = [UInt8](repeating: 0, count: w * h)
    for i in 0..<(w * h) { gray[i] = src[i * 4 + 3] }
    return CGImage(width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 8, bytesPerRow: w,
                   space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGBitmapInfo(rawValue: 0),
                   provider: CGDataProvider(data: Data(gray) as CFData)!, decode: nil,
                   shouldInterpolate: true, intent: .defaultIntent)!
}

// UIKit and SwiftUI share this fixed-size launch plate, including its plum edge.
let stillURL = root.appendingPathComponent("../../docs/digital/theme/stills/hero-04-tudor-mansion-twilight.png")
guard let stillSource = CGImageSourceCreateWithURL(stillURL as CFURL, nil),
      let still = CGImageSourceCreateImageAtIndex(stillSource, 0, nil) else {
    fatalError("Missing Tudor Mansion twilight artwork at \(stillURL.path)")
}
let launchWidth = 300
let launchHeight = 220
let launchCenter = CGPoint(x: 150, y: 110)
let abyss = 0x0e0715
for scale in [2, 3] {
    let c = context(launchWidth * scale, launchHeight * scale, opaque: true)
    c.scaleBy(x: CGFloat(scale), y: CGFloat(scale))
    let bounds = CGRect(x: 0, y: 0, width: launchWidth, height: launchHeight)
    c.setFillColor(rgb(abyss))
    c.fill(bounds)

    let stillWidth = bounds.height * CGFloat(still.width) / CGFloat(still.height)
    c.saveGState()
    c.clip(to: bounds)
    c.setAlpha(0.66)
    c.draw(still, in: CGRect(x: bounds.maxX - stillWidth, y: 0, width: stillWidth, height: bounds.height))
    c.restoreGState()
    let vignette = CGGradient(
        colorsSpace: space, colors: [rgb(0x271138, 0.35), rgb(abyss, 0.50), rgb(abyss)] as CFArray,
        locations: [0, 0.63, 1]
    )!
    c.scaleBy(x: 1, y: 0.73)
    let center = CGPoint(x: launchCenter.x, y: launchCenter.y / 0.73)
    c.drawRadialGradient(vignette, startCenter: center, startRadius: 0, endCenter: center, endRadius: 149,
                         options: [.drawsAfterEndLocation])
    c.scaleBy(x: 1, y: 1 / 0.73)

    let frame = bounds.insetBy(dx: 12, dy: 12)
    c.setLineWidth(0.65)
    c.setStrokeColor(rgb(0xd4af37, 0.44))
    c.stroke(frame)
    for corner in [CGPoint(x: frame.minX, y: frame.minY), CGPoint(x: frame.minX, y: frame.maxY),
                   CGPoint(x: frame.maxX, y: frame.minY), CGPoint(x: frame.maxX, y: frame.maxY)] {
        let dx: CGFloat = corner.x < bounds.midX ? 1 : -1
        let dy: CGFloat = corner.y < bounds.midY ? 1 : -1
        for (x, y) in [(5.0, 22.0), (11, 16), (16, 11), (22, 5)] {
            c.move(to: corner)
            c.addLine(to: CGPoint(x: corner.x + dx * x, y: corner.y + dy * y))
        }
        c.strokePath()
    }

    text(c, "CLUE", fontName: "AvenirNext-Heavy", size: 62, tracking: -1,
         centerX: 122, y: 98, color: rgb(0xf4eef6))
    text(c, "DVD", fontName: "AvenirNext-HeavyItalic", size: 26, tracking: 0,
         centerX: 229, y: 100, color: nil)
    c.move(to: CGPoint(x: 96, y: 73))
    c.addLine(to: CGPoint(x: 204, y: 73))
    c.strokePath()
    diamond(c, CGPoint(x: 150, y: 73), 3.5)
    write(c, assets.appendingPathComponent("ManorLaunchMark.imageset/ManorLaunchMark@\(scale)x.png"))
}
print("art written")
