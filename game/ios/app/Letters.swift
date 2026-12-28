import UIKit

/// The game's own lettering, as in Type.java: each character is a few thick strokes on a grid 100 high.
enum Letters {
    private static let source = [
        "A140 M13 100V51A38 38 0 0 1 51 13H127V100M13 63H127", "B140 M13 0V100M13 13H108.5A18.5 18.5 0 0 1 108.5 50H13M108.5 50A18.5 18.5 0 0 1 108.5 87H13", "C130 M130 13H50A37 37 0 0 0 50 87H130", "D140 M13 0V100M13 13H90A37 37 0 0 1 90 87H13", "E130 M130 13H50A37 37 0 0 0 50 87H130M13 50H118", "F125 M13 100V50A37 37 0 0 1 50 13H125M13 55H114", "G132 M132 13H50A37 37 0 0 0 50 87H119V50H76", "H140 M13 0V100M127 0V100M13 50H127", "I26 M13 0V100", "J130 M117 0V50A37 37 0 0 1 80 87H0", "K140 M13 0V100M127 0V12A38 38 0 0 1 89 50H13M89 50A38 38 0 0 1 127 88V100", "L120 M13 0V49A38 38 0 0 0 51 87H120", "M172 M13 100V51A38 38 0 0 1 51 13H159V100M86 13V76", "N140 M13 100V13H89A38 38 0 0 1 127 51V100", "O140 M50 13H90A37 37 0 0 1 90 87H50A37 37 0 0 1 50 13Z", "P140 M13 0V100M13 13H105A22 22 0 0 1 105 57H13", "Q140 M50 13H90A37 37 0 0 1 90 87H50A37 37 0 0 1 50 13ZM88 58L126 100", "R140 M13 0V100M13 13H108.5A18.5 18.5 0 0 1 108.5 50H13M89 50A38 38 0 0 1 127 88V100", "S140 M140 13H31.5A18.5 18.5 0 0 0 31.5 50H108.5A18.5 18.5 0 0 1 108.5 87H0", "T130 M0 13H130M65 13V100", "U140 M13 0V49A38 38 0 0 0 51 87H127V0", "V140 M13 0V34L70 86L127 34V0", "W172 M13 0V49A38 38 0 0 0 51 87H159V0M86 24V87", "X140 M13 0V12A38 38 0 0 0 51 50H89A38 38 0 0 1 127 88V100M127 0V12A38 38 0 0 1 89 50H51A38 38 0 0 0 13 88V100", "Y140 M13 0V12A38 38 0 0 0 51 50H127M127 0V49A38 38 0 0 1 89 87H13", "Z140 M0 13H127L13 87H140",
        "0140 M50 13H90A37 37 0 0 1 90 87H50A37 37 0 0 1 50 13Z", "1140 M30 13H75V100", "2140 M0 13H108.5A18.5 18.5 0 0 1 108.5 50H50A37 37 0 0 0 13 87H140", "3140 M0 13H108.5A18.5 18.5 0 0 1 108.5 50H22M108.5 50A18.5 18.5 0 0 1 108.5 87H0", "4140 M13 0V62H140M106 0V100", "5140 M134 13H13V50H108.5A18.5 18.5 0 0 1 108.5 87H0", "6140 M130 13H50A37 37 0 0 0 50 87H108.5A18.5 18.5 0 0 0 108.5 50H13", "7140 M0 13H127Q76 42 76 100", "8140 M31.5 50A18.5 18.5 0 0 1 31.5 13H108.5A18.5 18.5 0 0 1 108.5 50ZM31.5 50A18.5 18.5 0 0 0 31.5 87H108.5A18.5 18.5 0 0 0 108.5 50", "9140 M10 87H90A37 37 0 0 0 90 13H31.5A18.5 18.5 0 0 0 31.5 50H127", ":26 M13 18V44M13 60V86", ".26 M13 74V100", "+100 M8 50H92M50 8V92", "-90 M8 50H82"]
    private static let glyphs: [Character: (path: CGPath, width: CGFloat)] = {
        var g: [Character: (path: CGPath, width: CGFloat)] = [:]
        for s in source { let cut = s.firstIndex(of: " ")!; g[s.first!] = (parse(s[s.index(after: cut)...]), CGFloat(Double(s[s.index(after: s.startIndex)..<cut])!)) }
        return g
    }()

    /// Reads the small part of the usual path language that the letters use.
    private static func parse(_ d: Substring) -> CGPath {
        let p = CGMutablePath(); var x: CGFloat = 0, y: CGFloat = 0, rest = d
        while let cmd = rest.first {
            rest = rest.dropFirst(); let args = rest.prefix { !$0.isLetter }; rest = rest.dropFirst(args.count)
            let v = args.split(whereSeparator: { $0 == " " || $0 == "," }).map { CGFloat(Double($0)!) }
            switch cmd {
            case "M": x = v[0]; y = v[1]; p.move(to: CGPoint(x: x, y: y))
            case "L": x = v[0]; y = v[1]; p.addLine(to: CGPoint(x: x, y: y))
            case "H": x = v[0]; p.addLine(to: CGPoint(x: x, y: y))
            case "V": y = v[0]; p.addLine(to: CGPoint(x: x, y: y))
            case "Q": x = v[2]; y = v[3]; p.addQuadCurve(to: CGPoint(x: x, y: y), control: CGPoint(x: v[0], y: v[1]))
            case "Z": p.closeSubpath()
            case "A": arc(p, x, y, v[0], v[3] > 0, v[4] > 0, v[5], v[6]); x = v[5]; y = v[6]
            default: break
            }
        }
        return p
    }
    /// As curves that start and end on the exact points: addArc would put a hair of a line at each join, and the mitred corners show it.
    private static func arc(_ p: CGMutablePath, _ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ large: Bool, _ sweep: Bool, _ ex: CGFloat, _ ey: CGFloat) {
        let dx = ex-x, dy = ey-y, l = hypot(dx, dy), h = sqrt(max(0, r*r-l*l/4)), g: CGFloat = sweep == large ? -1 : 1
        let cx = (x+ex)/2 - g*h*dy/l, cy = (y+ey)/2 + g*h*dx/l, a = atan2(y-cy, x-cx)
        var w = atan2(ey-cy, ex-cx)-a; if sweep && w <= 0 { w += 2 * .pi }; if !sweep && w >= 0 { w -= 2 * .pi }
        let n = max(1, Int((abs(w)/(.pi/2)-0.001).rounded(.up))), s = w/CGFloat(n), k = 4/3*tan(s/4)
        for i in 0..<n {
            let a0 = a+CGFloat(i)*s, a1 = a0+s, end = i == n-1 ? CGPoint(x: ex, y: ey) : CGPoint(x: cx+r*cos(a1), y: cy+r*sin(a1))
            p.addCurve(to: end, control1: CGPoint(x: cx+r*(cos(a0)-k*sin(a0)), y: cy+r*(sin(a0)+k*cos(a0))), control2: CGPoint(x: cx+r*(cos(a1)+k*sin(a1)), y: cy+r*(sin(a1)-k*cos(a1))))
        }
    }

    private static func walk(_ s: String, _ f: (CGPath, CGFloat) -> Void) -> CGFloat {
        var x: CGFloat = 0, last: Character = " "
        for c in s.uppercased() { if let g = glyphs[c] { if last == "L" && c == "T" { x -= 52 }; f(g.path, x); x += g.width+8 } else { x += 46 }; last = c }
        return max(0, x-8)
    }
    /// Width in the letters' own units, 100 to the height.
    static func width(_ s: String) -> CGFloat { walk(s) { _, _ in } }
    static func path(_ s: String, size: CGFloat) -> CGPath { let p = CGMutablePath(), k = size/100; _ = walk(s) { g, x in p.addPath(g, transform: CGAffineTransform(a: k, b: 0, c: 0, d: k, tx: x*k, ty: 0)) }; return p }
    /// al: 0 from the left, .5 centred, 1 from the right. shade: a soft dark edge for reading over the 3D picture.
    static func draw(_ c: CGContext, _ s: String, _ x: CGFloat, _ top: CGFloat, _ size: CGFloat, _ al: CGFloat, _ col: UInt32, _ shade: Bool) {
        c.saveGState(); c.translateBy(x: x-width(s)*size/100*al, y: top); c.setLineJoin(.miter); c.setMiterLimit(4); let p = path(s, size: size)
        if shade { c.addPath(p); c.setStrokeColor(rgb(0xb0032024).cgColor); c.setLineWidth(size*0.4); c.strokePath() }
        c.addPath(p); c.setStrokeColor(rgb(col).cgColor); c.setLineWidth(size*0.26); c.strokePath(); c.restoreGState()
    }
}

/// 0xAARRGGBB, as the Android side writes colours.
func rgb(_ v: UInt32) -> UIColor { UIColor(red: CGFloat(v>>16&255)/255, green: CGFloat(v>>8&255)/255, blue: CGFloat(v&255)/255, alpha: CGFloat(v>>24)/255) }
let HOT: UInt32 = 0xffff6b43, DARK: UInt32 = 0xff240a02, PAN: UInt32 = 0xe010424a, WHITE: UInt32 = 0xffffffff

/// The shape of every panel and button: only the top left and bottom right corners are round.
func slab(_ r: CGRect, _ tl: CGFloat, _ br: CGFloat) -> CGPath {
    let p = CGMutablePath(), m = min(r.width, r.height), a = min(tl, m), b = min(br, m)
    p.move(to: CGPoint(x: r.minX+a, y: r.minY)); p.addLine(to: CGPoint(x: r.maxX, y: r.minY)); p.addLine(to: CGPoint(x: r.maxX, y: r.maxY-b))
    p.addQuarter(CGPoint(x: r.maxX, y: r.maxY), CGPoint(x: r.maxX-b, y: r.maxY), b); p.addLine(to: CGPoint(x: r.minX, y: r.maxY)); p.addLine(to: CGPoint(x: r.minX, y: r.minY+a))
    p.addQuarter(CGPoint(x: r.minX, y: r.minY), CGPoint(x: r.minX+a, y: r.minY), a); p.closeSubpath(); return p
}
private extension CGMutablePath { func addQuarter(_ corner: CGPoint, _ end: CGPoint, _ r: CGFloat) { if r > 0 { addArc(tangent1End: corner, tangent2End: end, radius: r) } } }
