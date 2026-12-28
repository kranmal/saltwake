import UIKit

/// The race display and the touch controls, as in MainActivity.Hud. Each part is a small tile that is drawn again only when what it shows changes.
final class Hud: UIView {
    private final class Tile: UIView {
        var sig = "", paint: (CGContext) -> Void = { _ in }
        override init(frame: CGRect) { super.init(frame: frame); isOpaque = false; isUserInteractionEnabled = false; contentMode = .redraw }
        required init?(coder: NSCoder) { fatalError() }
        override func draw(_ r: CGRect) { if let c = UIGraphicsGetCurrentContext() { c.translateBy(x: -frame.minX, y: -frame.minY); paint(c) } }
    }
    private static let glass: UInt32 = 0xb810424a, note: UInt32 = 0xe010424a
    unowned let a: Game; private var tiles: [String: Tile] = [:], used = Set<String>()
    var s = [Float](repeating: 0, count: 96), course: [Float]?, padSkim = false, padSpend = -1, steer: Float = 0, slow: Float = 0
    private var shown = -2, sk = 0, wasPlace = 0, overAt = 0.0, msg = "", msgAt = 0.0, u: CGFloat = 1, track = UIBezierPath(), mapSig = 0, mx: CGFloat = 0, mz: CGFloat = 0, ms: CGFloat = 1
    private var skim = CGRect.zero, surge = CGRect.zero, swell = CGRect.zero, shell = CGRect.zero, stop = CGRect.zero
    private var steerTouch: UITouch?, skimTouch: UITouch?, surgeTouch: UITouch?, ox: CGFloat = 0, oy: CGFloat = 0
    private var w: CGFloat { bounds.width }
    private var h: CGFloat { bounds.height }
    private var lefty: Bool { a.pick[12] == 1 }
    private var now: Double { CACurrentMediaTime() }

    init(_ a: Game) { self.a = a; super.init(frame: .zero); isMultipleTouchEnabled = true; isOpaque = false }
    required init?(coder: NSCoder) { fatalError() }
    override func layoutSubviews() {
        super.layoutSubviews(); u = w/100; let m = 3*u, k = 13*u
        skim = CGRect(x: w-4*u-k, y: h-m-k, width: k, height: k); surge = CGRect(x: skim.minX-11.4*u, y: h-m-9.6*u, width: 10*u, height: 9.6*u)
        swell = CGRect(x: surge.minX, y: surge.minY-7*u, width: surge.width, height: 6*u); shell = CGRect(x: skim.minX, y: skim.minY-7*u, width: skim.width, height: 6*u)
        stop = CGRect(x: w-9*u, y: 1.6*u, width: 5.6*u, height: 5.6*u); course = nil; tiles.values.forEach { $0.sig = "" }
    }
    /// The same button on the other side of the screen for left-handed play.
    private func at(_ r: CGRect) -> CGRect { lefty ? CGRect(x: w-r.maxX, y: r.minY, width: r.width, height: r.height) : r }

    // ---- what the thumbs do
    func send() { sw_input(steer, skimTouch != nil || padSkim || a.low, surgeTouch != nil || padSpend >= 0, Int32(padSpend >= 0 ? padSpend : sk), a.pick[13] == 1 ? 0 : slow) }
    func reset() { steerTouch = nil; skimTouch = nil; surgeTouch = nil; padSpend = -1; padSkim = false; steer = 0; slow = 0; sw_input(0, false, false, 0, 0) }
    func wipe() { overAt = 0; wasPlace = 0; msg = "" }
    func tilt(_ v: Float) { steer = v; send() }
    private func touched() { if a.pad { a.pad = false; a.padOff(); padSkim = false; padSpend = -1; a.centred = false } }
    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        for t in touches {
            if a.paused { return }; touched(); let p = t.location(in: self), m = CGPoint(x: lefty ? w-p.x : p.x, y: p.y), middle = (skim.minX+surge.maxX)/2 // m: where the touch would be for a right-handed player
            if stop.insetBy(dx: -10, dy: -10).contains(p) { a.stop(); return }
            if s[17] > 0 && surgeTouch == nil && swell.insetBy(dx: -4, dy: -4).contains(m) { surgeTouch = t; sk = 1 }
            else if s[17] > 0 && surgeTouch == nil && shell.insetBy(dx: -4, dy: -4).contains(m) { surgeTouch = t; sk = 2 }
            else if m.x < w*0.5 { if steerTouch == nil && (!a.tilting || a.pick[13] == 0) { steerTouch = t; ox = p.x; oy = p.y } }
            else if surgeTouch == nil && m.x < middle && m.x > surge.minX-40 && m.y > h*0.35 { surgeTouch = t; sk = 0 }
            else if skimTouch == nil && m.x >= middle && m.y > h*0.25 { skimTouch = t }
        }
        follow()
    }
    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) { if !a.paused { touched(); follow() } }
    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) {
        if a.paused { return }
        for t in touches { if t === steerTouch { steerTouch = nil; slow = 0; if !a.tilting { steer = 0 } }; if t === skimTouch { skimTouch = nil }; if t === surgeTouch { surgeTouch = nil } }
        follow()
    }
    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { reset() }
    private func follow() {
        if let t = steerTouch {
            let p = t.location(in: self), r: CGFloat = 72
            if !a.tilting { ox = max(p.x-r, min(p.x+r, ox)); steer = Float((p.x-ox)/r); if abs(steer) < 0.03 { steer = 0 } }
            oy = min(oy, p.y); slow = Float(max(0, min(1, (p.y-oy-14)/60)))
        }
        send()
    }

    // ---- drawing
    static func nth(_ n: Int) -> String { "\(n)" + (n == 1 ? "st" : n == 2 ? "nd" : n == 3 ? "rd" : "th") }
    static func time(_ v: Float) -> String { if v <= 0 { return "--" }; let c = Int(v*100); return String(format: "%d:%02d.%02d", c/6000, c/100%60, c%100) }
    private func say(_ m: String) { msg = m; msgAt = now }
    private func tile(_ name: String, _ r: CGRect, _ sig: String, _ paint: @escaping (CGContext) -> Void) {
        let t = tiles[name] ?? { let t = Tile(frame: r); tiles[name] = t; addSubview(t); return t }(); used.insert(name); t.isHidden = false; t.paint = paint
        if t.frame != r { t.frame = r }; if t.sig != sig { t.sig = sig; t.setNeedsDisplay() }
    }
    /// py is the line the letters stand on.
    private func text(_ c: CGContext, _ v: String, _ px: CGFloat, _ py: CGFloat, _ size: CGFloat, _ al: CGFloat, _ col: UInt32, _ shade: Bool) {
        let f = UIFont.systemFont(ofSize: size*u, weight: .bold), n = NSAttributedString(string: v, attributes: [.font: f, .foregroundColor: rgb(col)]); c.saveGState()
        if shade { c.setShadow(offset: CGSize(width: 0, height: 0.1*u), blur: 0.8*u, color: rgb(0xcc032024).cgColor) }
        n.draw(at: CGPoint(x: px-n.size().width*al, y: py-f.ascender)); c.restoreGState()
    }
    private func box(_ c: CGContext, _ r: CGRect, _ tl: CGFloat, _ br: CGFloat, _ col: UInt32) { c.setFillColor(rgb(col).cgColor); c.addPath(slab(r, tl*u, br*u)); c.fillPath() }
    private func flat(_ c: CGContext, _ r: CGRect, _ col: UInt32) { c.setFillColor(rgb(col).cgColor); c.fill(r) }
    /// A small label; al 0 starts at px, .5 is centred on it.
    private func chip(_ c: CGContext, _ v: String, _ px: CGFloat, _ tp: CGFloat, _ al: CGFloat, _ col: UInt32, _ ink: UInt32, _ br: CGFloat) {
        let k = NSAttributedString(string: v, attributes: [.font: UIFont.systemFont(ofSize: 1.6*u, weight: .bold)]).size().width+2*u, l = px-k*al
        box(c, CGRect(x: l, y: tp, width: k, height: 2.9*u), 0, br, col); text(c, v, l+u, tp+2.02*u, 1.6, 0, ink, false)
    }
    private func key(_ rect: CGRect, _ v: String, _ size: CGFloat, _ lit: Bool, _ litCol: UInt32, _ litInk: UInt32) {
        let r = at(rect), pad = a.pad
        tile(v, r, "\(lit)\(pad)") { [unowned self] c in
            box(c, r, 3, 0, lit ? litCol : Hud.glass); if !lit { flat(c, CGRect(x: r.minX, y: r.maxY-0.35*u, width: r.width, height: 0.35*u), WHITE) }
            text(c, v, r.midX, r.midY+size*(pad ? -0.1 : 0.36)*u, size, 0.5, lit ? litInk : WHITE, false)
            if pad { text(c, ["Skim": "A", "Surge": "X", "Swell": "Y"][v] ?? "B", r.midX, r.midY+1.7*u, 1.6, 0.5, lit ? litInk : 0xffc8dadb, false) }
        }
    }
    private func bar(_ name: String, _ l: CGFloat, _ tp: CGFloat, _ width: CGFloat, _ v: Float, _ col: UInt32) {
        let g = 0.25*u, k = 1.05*u, n = Int((width+g)/(k+g)), on = Int((v*Float(n)-0.01).rounded(.up)), x = l
        tile(name, CGRect(x: l, y: tp, width: width, height: 0.9*u), "\(on) \(col)") { [unowned self] c in for i in 0..<n { flat(c, CGRect(x: x+CGFloat(i)*(k+g), y: tp, width: k, height: 0.9*u), i < on ? col : 0x55ffffff) } }
    }
    private func words(_ name: String, _ v: String, _ x: CGFloat, _ y: CGFloat, _ width: CGFloat, _ size: CGFloat, _ al: CGFloat) { tile(name, CGRect(x: x-width*al-u, y: y-size*u-u, width: width+2*u, height: size*u+2.4*u), v) { [unowned self] c in text(c, v, x, y, size, al, WHITE, true) } }
    private func banner(_ v: String, _ tp: CGFloat, _ size: CGFloat, _ col: UInt32) {
        if v.isEmpty { return }; let z = min(size, 5600/max(1, Letters.width(v))), x = w/2
        tile("banner", CGRect(x: 20*u, y: tp-u, width: 60*u, height: 12*u), "\(v) \(size) \(col) \(tp)") { [unowned self] c in Letters.draw(c, v, x, tp, z*u, 0.5, col, true) }
    }

    /// Once for every picture on the screen, also behind the menus.
    func frame() {
        var ev = Int(sw_state(&s)); a.menus?.frame(s); let rc = s[17] > 0; if a.paused { ev = 0 }; if !a.paused && !a.auto { a.buzz(ev) }; used = []
        if ev & 32 != 0 { if rc { if s[5] == s[59] { say("Last lap") } } else { if s[5] > 1 { say(s[7] <= s[8]+0.001 ? "Best lap " + Hud.time(s[7]) : "Lap " + Hud.time(s[7]) + String(format: " +%.2f", s[7]-s[8])) }; a.save() } }
        for (bit, m) in [(512, "Go"), (8, "Off the edge"), (16, "Craft lost"), (256, "Surge ready"), (2048, "Swell away"), (4096, "Shell up"), (8192, "Shell took the hit"), (16384, "Rocked by a swell")] where ev & bit != 0 { say(m) }
        if s[23] > 0 { words("stopped", "The 3D view stopped. Close the app and open it again.", w/2, h/2, 70*u, 2, 0.5) }
        if Int(s[63]) != shown { shown = Int(s[63]); course = nil }
        if !a.paused { race(Int(s[0]), rc) }
        for (n, t) in tiles where !used.contains(n) { t.isHidden = true }
    }
    private func race(_ mode: Int, _ rc: Bool) {
        let t = now
        if a.on && !(shown == a.pick[7] && s[67] == 0) { msg = ""; words("preparing", "Preparing " + a.course, w/2, h*0.46, 50*u, 2.4, 0.5); return }
        if rc && mode == 1 && s[21] == 0 { let pl = Int(s[18]); if wasPlace > 0 && pl != wasPlace && s[22] > 3 { say((pl < wasPlace ? "Up to " : "Down to ") + Hud.nth(pl)) }; wasPlace = pl }
        if s[21] == 0 { overAt = 0 } else if rc { if overAt == 0 { overAt = t; say("Finished " + Hud.nth(Int(s[18]))) }; if t-overAt > 1.8 { a.finished(s); return } }
        if course == nil && a.on && shown >= 0 {
            let m = courseLine(), o = outline(m); course = m; mapSig += 1; ms = min(12.5*u/o.x.span, 9.5*u/o.z.span); mx = w-11*u-o.x.upperBound*ms; mz = 2.6*u+o.z.upperBound*ms
            track = UIBezierPath(cgPath: saltwakeTrack(m))
        }

        // top left: place, lap and hull
        let L = 5*u, T = 2.8*u, lap = max(1, Int(s[5])), laps = rc ? "Lap \(min(lap, Int(s[59]))) of \(Int(s[59]))" : "Lap \(lap)", n = String(Int(s[18]))
        tile("place", CGRect(x: L-u, y: T-u, width: 32*u, height: 8.2*u), "\(rc) \(n) \(laps)") { [unowned self] c in
            var k = L; if rc { Letters.draw(c, n, L, T, 6.2*u, 0, WHITE, true); k += Letters.width(n)*0.062*u+1.2*u }
            chip(c, rc ? "of 8" : "Time trial", k, T, 0, HOT, DARK, 0); chip(c, laps, k, T+3.1*u, 0, Hud.note, WHITE, 1.2)
        }
        bar("hull", L, T+7.5*u, 19*u, s[4], s[20] > 0 ? 0xff35e3d0 : s[4] < 0.3 ? 0xffff5a3c : WHITE); words("hullword", s[20] > 0 ? "Hull, shell up" : s[4] < 0.3 ? "Hull low" : "Hull", L, T+10.5*u, 20*u, 1.6, 0)

        // top middle: clock and gaps
        let clock = rc ? s[22] : s[6], cl = clock <= 0 ? "0:00.00" : Hud.time(clock), mid = w/2
        tile("clock", CGRect(x: mid-14*u, y: T-u, width: 28*u, height: 4.8*u), cl) { [unowned self] c in Letters.draw(c, cl, mid, T, 2.8*u, 0.5, WHITE, true) }
        let gap = !rc ? "Best " + Hud.time(s[8]) + "   Last " + Hud.time(s[7]) + (s[27] > 0 ? String(format: "   Ghost %+.1f", -s[26]) : "") : (s[18] > 1 ? String(format: "Ahead %.1f s", s[24]) : "Leading") + (s[18] < 8 ? String(format: "   Behind %.1f s", s[25]) : "")
        tile("gap", CGRect(x: mid-24*u, y: T+3.9*u, width: 48*u, height: 2.9*u), gap) { [unowned self] c in chip(c, gap, mid, T+3.9*u, 0.5, Hud.note, WHITE, 1.2) }

        // bottom middle: speed and charge
        let v = String(Int(s[2].rounded())), full = s[3] >= 1, foot = h
        tile("speed", CGRect(x: mid-14*u, y: h-13*u, width: 28*u, height: 6.9*u), v) { [unowned self] c in let vw = Letters.width(v)*0.048*u, x0 = mid-(vw+5*u)/2; Letters.draw(c, v, x0, foot-12*u, 4.8*u, 0, WHITE, true); text(c, "km/h", x0+vw+u, foot-7.3*u, 1.75, 0, WHITE, true) }
        bar("charge", mid-14.2*u, h-5.8*u, 28.4*u, s[3], full ? 0xff35e39a : HOT); words("chargeword", full ? "Surge ready" : s[69] > 0.5 ? "Riding the current" : rc && s[19] > 0.35 ? "Riding the wake" : "Surge charge", mid, h-2.6*u, 28*u, 1.6, 0.5)

        // map and pause
        if course != nil {
            let area = CGRect(x: w-25*u, y: 1.4*u, width: 15.5*u, height: 12*u), put = CGAffineTransform(a: ms, b: 0, c: 0, d: -ms, tx: mx, ty: mz), s = s
            tile("map", area, "\(mapSig)") { [unowned self] c in var t = put; if let p = track.cgPath.copy(using: &t) { c.addPath(p); c.setLineWidth(0.5*u); c.setStrokeColor(rgb(0xddffffff).cgColor); c.strokePath() } }
            tile("dots", area, "\(s[12]) \(s[13]) \(s[42...57])") { [unowned self] c in
                func dot(_ x: Float, _ z: Float, _ r: CGFloat, _ col: UInt32) { let p = CGPoint(x: CGFloat(x), y: CGFloat(z)).applying(put); c.setFillColor(rgb(col).cgColor); c.fillEllipse(in: CGRect(x: p.x-r*u, y: p.y-r*u, width: 2*r*u, height: 2*r*u)) }
                if rc { for i in 1..<8 { dot(s[42+i*2], s[43+i*2], 0.4, Game.tint(i, Int(s[64]))) } } else if s[27] > 0 { dot(s[61], s[62], 0.4, 0xff35e3d0) }
                dot(s[12], s[13], 0.75, WHITE); dot(s[12], s[13], 0.55, HOT)
            }
        }
        let q = stop; tile("stop", stop, "") { [unowned self] c in for x in [-1.1, 0.35] as [CGFloat] { flat(c, CGRect(x: q.midX+x*u, y: q.midY-1.3*u, width: 0.75*u, height: 2.6*u), 0xe6ffffff) } }

        // thumbs
        key(skim, "Skim", 2, skimTouch != nil || s[11] > 0.5, WHITE, DARK); key(surge, "Surge", 1.75, full, HOT, DARK); if rc { key(swell, "Swell", 1.75, full, 0xff35c9b4, DARK); key(shell, "Shell", 1.75, full, 0xff35c9b4, DARK) }
        let tilting = a.tilting, held = steerTouch != nil
        if !tilting || a.pick[13] == 0 {
            let pw = 11*u, ph = 4.5*u, sx = held && !tilting ? ox : lefty ? w-5*u-pw : 5*u+pw, sy = held && !tilting ? min(oy, h-3*u-ph) : h-3*u-ph, r = CGRect(x: sx-pw, y: sy-ph, width: 2*pw, height: 2*ph)
            tile("rest", r, "") { [unowned self] c in box(c, r, 3, 0, Hud.glass); flat(c, CGRect(x: r.minX, y: r.maxY-0.35*u, width: r.width, height: 0.35*u), WHITE); flat(c, CGRect(x: sx-0.12*u, y: sy-1.5*u, width: 0.24*u, height: 3*u), 0x80ffffff) }
            let lean = held || tilting && !a.auto ? steer : s[15], k = CGRect(x: sx+CGFloat(lean)*(pw-3.4*u)-2.8*u, y: sy+CGFloat(slow)*1.2*u-3.1*u, width: 5.6*u, height: 6.2*u)
            tile("knob", k, "\(held)") { [unowned self] c in box(c, k, 2.2, 0, held ? WHITE : 0xffdfe6e6) }
            if a.pick[13] == 0 { words("slow", a.pad ? "Left trigger slows" : "Pull down to slow", sx, sy-ph-0.8*u, 20*u, 1.6, 0.5) }
        } else {
            let sx = lefty ? w-16*u : 16*u, sy = h-4.2*u, k = CGRect(x: sx+CGFloat(a.auto ? s[15] : steer)*8*u-u, y: sy-1.6*u, width: 2*u, height: 3.2*u)
            tile("level", CGRect(x: sx-9*u, y: sy-0.15*u, width: 18*u, height: 0.3*u), "") { [unowned self] c in flat(c, CGRect(x: sx-9*u, y: sy-0.15*u, width: 18*u, height: 0.3*u), 0x80ffffff) }
            tile("lean", k, "") { [unowned self] c in box(c, k, 0.8, 0, WHITE) }
        }

        // words in the middle
        if mode == 0 { banner(String(max(1, 3-Int(s[1]))), h*0.34, 9, WHITE); return }
        if s[68] > 0 { let y = h*0.29; tile("edge", CGRect(x: mid-10*u, y: y, width: 20*u, height: 2.9*u), "") { [unowned self] c in chip(c, "Open edge", mid, y, 0.5, 0xffc9200e, WHITE, 1.2) } }
        if t-msgAt < 1.6 { banner(msg, h*0.37, 3.6, WHITE) } else if s[9] > 0.25 && a.pick[14] > 0 { banner("Boost", h*0.37, 3.2, 0xffc8ff4a) }
    }
    private func saltwakeTrack(_ m: [Float]) -> CGPath { Saltwake.track(m) { CGPoint(x: $0, y: $1) } }
}
