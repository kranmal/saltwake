import UIKit

/// A view that can draw the slab shape behind its children.
class Slab: UIView {
    override class var layerClass: AnyClass { CAShapeLayer.self }
    var shape: CAShapeLayer { layer as! CAShapeLayer }
    var tl: CGFloat = 0, br: CGFloat = 0
    func fill(_ col: UInt32, _ tl: CGFloat = 0, _ br: CGFloat = 0) { shape.fillColor = rgb(col).cgColor; self.tl = tl; self.br = br; setNeedsLayout() }
    override func layoutSubviews() { super.layoutSubviews(); shape.path = slab(bounds, tl, br) }
}

/// A row or column that measures and places its children the way Android's LinearLayout does, so that the screens keep the sizes of the original.
final class Line: Slab {
    static let wrap: CGFloat = -2, match: CGFloat = -1
    struct Item { let view: UIView; let w, h, weight, gap: CGFloat }
    let down: Bool; var items: [Item] = []; var pad = UIEdgeInsets.zero; var centred = false; var least: CGFloat = 0; var clips = false
    init(down: Bool) { self.down = down; super.init(frame: .zero); shape.fillColor = nil }
    required init?(coder: NSCoder) { fatalError() }
    /// gap: the space before this child, along the line.
    @discardableResult func add(_ v: UIView, w: CGFloat? = nil, h: CGFloat = wrap, weight: CGFloat = 0, gap: CGFloat = 0) -> Line { items.append(Item(view: v, w: w ?? (down ? Line.match : Line.wrap), h: h, weight: weight, gap: gap)); addSubview(v); setNeedsLayout(); return self }
    func clear() { items.forEach { $0.view.removeFromSuperview() }; items = [] }

    private func arrange(_ size: CGSize, place: Bool) -> CGSize {
        let iw = size.width-pad.left-pad.right, ih = size.height-pad.top-pad.bottom, main = down ? ih : iw
        var out = [CGSize](repeating: .zero, count: items.count), used = items.reduce(0) { $0+$1.gap }, total = items.reduce(0) { $0+$1.weight }
        func measure(_ it: Item, _ along: CGFloat?) -> CGSize {
            if down {
                var w = it.w >= 0 ? it.w : iw
                if it.w == Line.wrap || it.w == Line.match && !iw.isFinite { w = min(iw, it.view.sizeThatFits(CGSize(width: iw, height: .infinity)).width) }
                return CGSize(width: w, height: along ?? (it.h >= 0 ? it.h : it.view.sizeThatFits(CGSize(width: w, height: .infinity)).height))
            }
            let w = along ?? (it.w >= 0 ? it.w : it.view.sizeThatFits(CGSize(width: max(0, iw-used), height: .infinity)).width)
            return CGSize(width: w, height: it.h >= 0 ? it.h : it.view.sizeThatFits(CGSize(width: w, height: .infinity)).height)
        }
        if !main.isFinite { total = 0 }
        for (i, it) in items.enumerated() where it.weight == 0 || total == 0 { out[i] = measure(it, nil); used += down ? out[i].height : out[i].width }
        let spare = max(0, main-used)
        if total > 0 { for (i, it) in items.enumerated() where it.weight > 0 { let k = spare*it.weight/total; out[i] = measure(it, k); used += k } }
        if place {
            var at = down ? pad.top : pad.left
            for (i, it) in items.enumerated() {
                at += it.gap
                if down { it.view.frame = CGRect(x: pad.left, y: at, width: out[i].width, height: out[i].height); at += out[i].height }
                else { let h = it.h == Line.match ? ih : out[i].height; it.view.frame = CGRect(x: at, y: centred ? pad.top+(ih-h)/2 : pad.top, width: out[i].width, height: h); at += out[i].width }
            }
        }
        let cross = out.map { down ? $0.width : $0.height }.max() ?? 0
        return down ? CGSize(width: cross+pad.left+pad.right, height: max(least, used+pad.top+pad.bottom)) : CGSize(width: used+pad.left+pad.right, height: max(least, cross+pad.top+pad.bottom))
    }
    override func sizeThatFits(_ size: CGSize) -> CGSize { arrange(size, place: false) }
    override func layoutSubviews() {
        super.layoutSubviews(); _ = arrange(bounds.size, place: true)
        if clips { let m = CAShapeLayer(); m.path = slab(bounds, tl, br); layer.mask = m }
    }
}

/// Text with room around it and, if wanted, a widest width and a slab behind it.
final class Label: UILabel {
    var pad = UIEdgeInsets.zero, widest = CGFloat.infinity
    init(_ s: String, _ size: CGFloat, _ col: UInt32, _ weight: UIFont.Weight) { super.init(frame: .zero); numberOfLines = 0; font = .systemFont(ofSize: size, weight: weight); textColor = rgb(col); set(s) }
    required init?(coder: NSCoder) { fatalError() }
    func set(_ s: String) { let p = NSMutableParagraphStyle(); p.lineSpacing = font.pointSize*0.12; p.alignment = textAlignment; attributedText = NSAttributedString(string: s, attributes: [.paragraphStyle: p, .font: font!, .foregroundColor: textColor!]) }
    func right() -> Label { textAlignment = .right; set(text ?? ""); return self }
    func shade(_ u: CGFloat) { layer.shadowColor = rgb(0xff032024).cgColor; layer.shadowOpacity = 0.8; layer.shadowRadius = u*0.3; layer.shadowOffset = CGSize(width: 0, height: u*0.1) }
    override func sizeThatFits(_ size: CGSize) -> CGSize {
        let w = min(size.width, widest)-pad.left-pad.right, s = super.sizeThatFits(CGSize(width: w.isFinite ? max(0, w) : 10000, height: 10000))
        return CGSize(width: ceil(min(s.width, w))+pad.left+pad.right, height: ceil(s.height)+pad.top+pad.bottom)
    }
    override func drawText(in r: CGRect) { super.drawText(in: r.inset(by: pad)) }
}

/// Takes no room of its own, so it grows only as far as its neighbours do.
class Thin: UIView { override func sizeThatFits(_ size: CGSize) -> CGSize { .zero } }

/// The round mark: a sun cut by the lines of a wake.
final class Mark: Thin {
    private static let path: CGPath = {
        let cut = CGMutablePath(); for r in [CGRect(x: 0, y: 36, width: 100, height: 9), CGRect(x: 0, y: 59, width: 100, height: 9), CGRect(x: 0, y: 82, width: 100, height: 9), CGRect(x: 76, y: 45, width: 9, height: 14), CGRect(x: 44, y: 68, width: 9, height: 14)] { cut.addRect(r) }
        return CGPath(ellipseIn: CGRect(x: 0, y: 0, width: 100, height: 100), transform: nil).subtracting(cut)
    }()
    private let sun = CAShapeLayer()
    init() { super.init(frame: .zero); backgroundColor = .white; sun.fillColor = rgb(DARK).cgColor; sun.path = Mark.path; layer.addSublayer(sun) }
    required init?(coder: NSCoder) { fatalError() }
    override func layoutSubviews() { let k = min(bounds.width, bounds.height)*0.68/100; CATransaction.begin(); CATransaction.setDisableActions(true); sun.setAffineTransform(CGAffineTransform(a: k, b: 0, c: 0, d: k, tx: bounds.midX-50*k, ty: bounds.midY-50*k)); CATransaction.commit() }
}

/// A line or a stack of lines in the lettering; it shrinks to fit the width it is given.
final class Word: UIView {
    private let lines: [String], size: CGFloat, widest: CGFloat
    init(_ s: String, _ size: CGFloat, max most: CGFloat, stack: Bool = false, wake: Bool = false) {
        lines = stack ? s.split(separator: " ").map(String.init) : [s]; widest = lines.map(Letters.width).max() ?? 1; self.size = min(size, most*100/Swift.max(1, widest)); super.init(frame: .zero)
        if wake { let bar = CALayer(); bar.backgroundColor = UIColor.white.cgColor; bar.frame = CGRect(x: -self.size*4.2, y: self.size*0.74, width: self.size*4.21, height: self.size*0.26); layer.addSublayer(bar) }
        for (i, l) in lines.enumerated() { let s = CAShapeLayer(); s.path = Letters.path(l, size: self.size); s.strokeColor = UIColor.white.cgColor; s.fillColor = nil; s.lineWidth = self.size*0.26; s.lineJoin = .miter; s.miterLimit = 4; s.position = CGPoint(x: 0, y: CGFloat(i)*self.size*1.17); layer.addSublayer(s) }
        isAccessibilityElement = true; accessibilityLabel = s; accessibilityTraits = .header
    }
    required init?(coder: NSCoder) { fatalError() }
    override func sizeThatFits(_ s: CGSize) -> CGSize { CGSize(width: ceil(widest*size/100), height: ceil(size*(1.17*CGFloat(lines.count)-0.17))) }
}

/// Anything that can be pressed. With a gamepad the marked one has a border.
final class Key: UIControl {
    override class var layerClass: AnyClass { CAShapeLayer.self }
    private let col: UInt32, tl: CGFloat, br: CGFloat, edge: CGFloat, run: () -> Void; let body: UIView; let name: String; var least: CGFloat = 0
    var marked = false { didSet { setNeedsLayout() } }
    init(_ name: String, body: UIView, col: UInt32, tl: CGFloat, br: CGFloat, edge: CGFloat, run: @escaping () -> Void) {
        self.name = name; self.body = body; self.col = col; self.tl = tl; self.br = br; self.edge = edge; self.run = run; super.init(frame: .zero)
        body.isUserInteractionEnabled = false; addSubview(body); addTarget(self, action: #selector(press), for: .touchUpInside); isAccessibilityElement = true; accessibilityLabel = name; accessibilityTraits = .button; isExclusiveTouch = true
    }
    required init?(coder: NSCoder) { fatalError() }
    @objc func press() { run() }
    override func accessibilityActivate() -> Bool { run(); return true }
    override var isHighlighted: Bool { didSet { alpha = isHighlighted ? 0.7 : 1 } }
    override func sizeThatFits(_ size: CGSize) -> CGSize { let s = body.sizeThatFits(size); return CGSize(width: s.width, height: max(least, s.height)) }
    override func layoutSubviews() {
        super.layoutSubviews(); body.frame = bounds; let s = layer as! CAShapeLayer; s.fillColor = rgb(col).cgColor
        s.path = slab(marked ? bounds.insetBy(dx: edge/2, dy: edge/2) : bounds, tl, br); s.strokeColor = marked ? rgb(col == WHITE ? HOT : WHITE).cgColor : nil; s.lineWidth = edge
    }
}

/// Small flat drawings: the craft's figures, and the steps of a setting.
final class Cells: UIView {
    private let paint: (CGContext, CGRect) -> Void
    init(_ paint: @escaping (CGContext, CGRect) -> Void) { self.paint = paint; super.init(frame: .zero); isOpaque = false; contentMode = .redraw }
    required init?(coder: NSCoder) { fatalError() }
    override func draw(_ r: CGRect) { if let c = UIGraphicsGetCurrentContext() { paint(c, bounds) } }
}

/// The line of a course, scaled to fit.
func outline(_ m: [Float]) -> (x: ClosedRange<CGFloat>, z: ClosedRange<CGFloat>) {
    var x0 = Float.infinity, x1 = -Float.infinity, z0 = Float.infinity, z1 = -Float.infinity
    for i in stride(from: 0, to: m.count, by: 2) { x0 = min(x0, m[i]); x1 = max(x1, m[i]); z0 = min(z0, m[i+1]); z1 = max(z1, m[i+1]) }
    return (CGFloat(x0)...CGFloat(x1), CGFloat(z0)...CGFloat(z1))
}
func track(_ m: [Float], _ at: (CGFloat, CGFloat) -> CGPoint) -> CGPath { let p = CGMutablePath(); for i in stride(from: 0, to: m.count, by: 2) { let q = at(CGFloat(m[i]), CGFloat(m[i+1])); if i == 0 { p.move(to: q) } else { p.addLine(to: q) } }; p.closeSubpath(); return p }
func courseLine() -> [Float] { var m = [Float](repeating: 0, count: 320); sw_map(&m, 160); return m }
extension ClosedRange where Bound == CGFloat { var span: CGFloat { Swift.max(0.001, upperBound-lowerBound) }; var mid: CGFloat { (upperBound+lowerBound)/2 } }

final class CourseMap: UIView {
    private(set) var done = false; private let line = CAShapeLayer(), u: CGFloat
    init(u: CGFloat) { self.u = u; super.init(frame: .zero); line.fillColor = nil; line.strokeColor = UIColor.white.cgColor; line.lineWidth = 0.85*u; line.lineJoin = .round; layer.addSublayer(line); isAccessibilityElement = true; accessibilityLabel = "Map of this course"; accessibilityTraits = .image }
    required init?(coder: NSCoder) { fatalError() }
    func load() {
        if bounds.width == 0 { return }
        let m = courseLine(), o = outline(m), k = min((bounds.width-2*u)/o.x.span, (bounds.height-2*u)/o.z.span), c = CGPoint(x: bounds.midX, y: bounds.midY)
        line.path = track(m) { x, z in CGPoint(x: c.x+(x-o.x.mid)*k, y: c.y-(z-o.z.mid)*k) }; done = true
    }
}
