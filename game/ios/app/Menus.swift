import UIKit

/// Four rounds. Each is kept as the finishing order, so the points can always be worked out again.
struct Cup {
    static let pts = [10, 8, 6, 5, 4, 3, 2, 1]
    var craft: Int, level: Int, rounds: [String] = []
    init(craft: Int, level: Int) { self.craft = craft; self.level = level }
    init?(_ s: String) {
        let p = s.split(separator: "|", omittingEmptySubsequences: false).map(String.init); guard p.count >= 2, let c = Int(p[0]), let l = Int(p[1]) else { return nil }
        craft = c&3; level = min(2, max(0, l)); for r in p.dropFirst(2).prefix(4) { if String(r.sorted()) != "01234567" { return nil }; rounds.append(r) }
    }
    var text: String { (["\(craft)", "\(level)"]+rounds).joined(separator: "|") }
    var done: Int { rounds.count }
    var round: Int { min(3, done) }
    private static func order(_ r: String) -> [Int] { r.compactMap(\.wholeNumberValue) }
    func last(_ w: Int) -> Int { rounds.last.flatMap { Cup.order($0).firstIndex(of: w) }.map { Cup.pts[$0] } ?? 0 }
    func points() -> [Int] { var p = [Int](repeating: 0, count: 8); for r in rounds { for (i, w) in Cup.order(r).enumerated() { p[w] += Cup.pts[i] } }; return p }
    /// Most points first; level on points, whoever did better in the latest round.
    func standing() -> [Int] { let p = points(); return (0..<8).sorted { x, y in p[x] != p[y] ? p[x] > p[y] : last(x) != last(y) ? last(x) > last(y) : x < y } }
}

/// Every screen except the race itself. Sizes are in hundredths of the screen's width, as in the mockup.
final class Menus: UIView {
    private static let nth = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth"]
    private static let fact = ["Wide bends, gentle hills, average width", "Longest bends, highest hills, widest road", "Tightest bends, steepest banking, narrowest road", "Straights and quick side-steps, nearly flat"]
    private static let scene = ["A flooded port at dawn. Wide, flowing bends between drowned towers, with sea stacks and a windowed tunnel.", "A cracked ice shelf at noon. Very long sweepers, big climbs and drops, open edges and one long ice tunnel.", "A basalt coast at night. Narrow, steeply banked switchbacks through close hoops, with short tunnels.", "The old docks after dark, in the rain. Straights broken by sudden side-steps, past lit windows and signs."]
    private static let look = ["Balanced and forgiving. Needle nose, twin pods.", "Long and narrow. Quickest in a straight line, slow to turn.", "Short nose, wide pods. Turns on a coin, easily knocked.", "Broad and heavy. Charges fast when low."]
    private static let bars = [[68,68,58,52], [93,56,28,47], [48,95,95,38], [49,53,46,95]] // top speed, pick-up, turning, charge: from the rules' own figures
    private static let set = [[4, 0, 1, 11, 12, 13], [-1, 3, 2, 14, 9, 10]]
    private static let SIDE: UInt32 = 0xd903161b, MID: UInt32 = 0x9903161b, CLEAR: UInt32 = 0x0003161b, INK: UInt32 = 0xff03161b, FAINT: UInt32 = 0x12ffffff
    private struct Slot { let view: UIView; let l, t, r, b, w, h: CGFloat? }

    override class var layerClass: AnyClass { CAGradientLayer.self }
    unowned let a: Game; private(set) var cur = ""; var from = "title"
    private var u: CGFloat = 1, H: CGFloat = 46, slots: [Slot] = [], chip: UIView?, map: CourseMap?, table: Line?, sure = false, shownOrder: [Int]?, primary: Key?
    init(_ a: Game) { self.a = a; super.init(frame: .zero); isHidden = true; accessibilityViewIsModal = true }
    required init?(coder: NSCoder) { fatalError() }
    func size(_ s: CGSize) { u = s.width/100; H = s.height/u; if !cur.isEmpty { show(cur) } }

    // ---- pieces
    /// Placed by its left or right and its top or bottom; centred where neither is given.
    @discardableResult private func put<T: UIView>(_ v: T, l: CGFloat? = nil, t: CGFloat? = nil, r: CGFloat? = nil, b: CGFloat? = nil, w: CGFloat? = nil, h: CGFloat? = nil) -> T { slots.append(Slot(view: v, l: l, t: t, r: r, b: b, w: w, h: h)); addSubview(v); setNeedsLayout(); return v }
    override func layoutSubviews() {
        super.layoutSubviews()
        for s in slots {
            let room = bounds.width-((s.l ?? 0)+(s.r ?? 0))*u, w = s.w.map { $0*u }, fit = s.w != nil && s.h != nil ? .zero : s.view.sizeThatFits(CGSize(width: w ?? room, height: .infinity))
            let k = CGSize(width: w ?? min(room, fit.width), height: s.h.map { $0*u } ?? fit.height)
            let x = s.l.map { $0*u } ?? s.r.map { bounds.width-$0*u-k.width } ?? (bounds.width-k.width)/2, y = s.t.map { $0*u } ?? s.b.map { bounds.height-$0*u-k.height } ?? (bounds.height-k.height)/2
            s.view.frame = CGRect(x: x, y: y, width: k.width, height: k.height)
        }
    }
    private func text(_ s: String, _ size: CGFloat, _ col: UInt32 = WHITE, bold: Bool = false) -> Label { Label(s, size*u, col, bold ? .bold : .medium) }
    private func room(_ x: CGFloat, _ y: CGFloat) -> UIEdgeInsets { UIEdgeInsets(top: y*u, left: x*u, bottom: y*u, right: x*u) }
    private func button(_ s: String, _ hot: Bool = false, _ run: @escaping () -> Void) -> Key { button(s, hot ? HOT : PAN, hot ? DARK : WHITE, 2.2, 0, run: run) }
    private func button(_ s: String, _ col: UInt32, _ ink: UInt32, _ tl: CGFloat, _ br: CGFloat, size: CGFloat = 1.75, side: CGFloat = 2.4, left: Bool = false, run: @escaping () -> Void) -> Key {
        let t = Label(s, size*u, ink, .semibold); t.textAlignment = left ? .left : .center; t.set(s); t.pad = room(side, 0)
        let k = Key(s, body: t, col: col, tl: tl*u, br: br*u, edge: 0.38*u, run: run); k.least = 5.3*u; if col == HOT && primary == nil { primary = k }; return k
    }
    private func rowOf(_ gap: CGFloat, _ v: UIView...) -> Line { let l = Line(down: false); for (i, x) in v.enumerated() { l.add(x, gap: i > 0 ? gap*u : 0) }; return l }
    /// A joined row or column of choices; the chosen one is white. The first name in the list is the setting's own.
    private func tabs(_ option: Int, down: Bool = false, w: CGFloat = 0, _ f: @escaping (Int) -> Void) -> Line {
        let l = Line(down: down), names = Game.OPT[option].dropFirst(), sel = a.pick[option]
        for (i, s) in names.enumerated() { let on = i == sel, k = button(s, on ? WHITE : PAN, on ? Menus.INK : WHITE, i == 0 ? 2.2 : 0, i == names.count-1 ? 2.2 : 0, left: down) { f(i) }; if on { k.accessibilityTraits.insert(.selected) }; l.add(k, w: down ? w*u : Line.wrap, gap: i > 0 ? 0.4*u : 0) }
        return l
    }
    /// The coloured strip under a heading: the mark, a line of text, and short facts.
    private func strip(col: UInt32 = HOT, w: CGFloat? = nil, size: CGFloat = 1.75, _ main: String, _ more: String...) -> Line {
        let l = Line(down: false); l.fill(col, 0, 2.2*u); l.least = 4.4*u; l.add(Mark(), w: 5.4*u, h: Line.match); let t = text(main, size, DARK, bold: true); t.pad = room(1.5, 1.05); if w == nil { t.widest = 42*u }; l.add(t, h: Line.match, weight: w == nil ? 0 : 1)
        for s in more { let d = Thin(); d.backgroundColor = rgb(DARK); l.add(d, w: 0.2*u, h: Line.match); let q = text(s, 1.75, DARK, bold: true); q.pad = room(1.5, 0); l.add(q, h: Line.match) }; return l
    }
    @discardableResult private func head(_ s: String, _ size: CGFloat, stack: Bool = false, _ strip: Line) -> Line { let l = Line(down: true); l.add(Word(s, size*u, max: 42*u, stack: stack), w: Line.wrap); l.add(strip, w: Line.wrap, gap: 1.5*u); return put(l, l: 6, t: 4.9) }
    private func back(_ c: UInt32...) {
        let g = layer as! CAGradientLayer, down = cur == "title"; CATransaction.begin(); CATransaction.setDisableActions(true); g.colors = c.map { rgb($0).cgColor }; g.locations = c.count == 3 ? down ? [0, 0.44, 0.72] : [0, 0.38, 0.74] : nil
        g.startPoint = down ? CGPoint(x: 0.5, y: 0) : CGPoint(x: 0, y: 0.5); g.endPoint = down ? CGPoint(x: 0.5, y: 1) : CGPoint(x: 1, y: 0.5); CATransaction.commit()
    }
    private func panel(_ x: CGFloat, _ y: CGFloat? = nil) -> Line { let l = Line(down: true); l.fill(PAN, 0, 2.6*u); l.pad = room(x, y ?? x*0.85); return l }

    // ---- moving between screens
    func show(_ s: String) {
        let tag = marked?.name, same = s == cur; cur = s; clear(); if s != "cup" || !same { sure = false }; isHidden = false
        let shot: Int32 = s == "title" ? 1 : s == "craft" ? 2 : ["course", "cup", "help"].contains(s) ? 3 : s == "results" ? 4 : frozen ? 0 : 1; sw_camera((a.calm && !frozen && s != "results" ? 10 : 0)+shot)
        switch s { case "course": course(); case "craft": craft(); case "settings": settings(); case "effects": effects(); case "pause": pause(); case "results": results(); case "cup": cup(); case "help": help(); default: title() }
        let c = Line(down: false); c.fill(0xe006181d, 0, 1.4*u); c.pad = room(2, 1); c.add(text("Preparing this course", 2, bold: true)); c.isHidden = true; chip = put(c, t: H*0.44)
        if let tag { mark(keys.first { $0.name == tag }) }; if a.pad && marked == nil { aim() }
        if !same { UIAccessibility.post(notification: .screenChanged, argument: nil) }
    }
    func hide() { cur = ""; isHidden = true; clear(); UIAccessibility.post(notification: .screenChanged, argument: nil) }
    private func clear() { slots.forEach { $0.view.removeFromSuperview() }; slots = []; chip = nil; map = nil; table = nil; primary = nil; marked = nil }
    /// The race stands still behind these.
    var frozen: Bool { cur == "pause" || (cur == "settings" || cur == "effects") && from == "pause" }
    func back() {
        switch cur {
        case "", "title": break
        case "settings": show(from)
        case "effects": show("settings")
        case "pause": a.play()
        case "results": leave(a.cup != nil && a.inCup ? "cup" : "title")
        case "help": show(a.inCup ? "cup" : "course")
        default: show("title")
        }
    }
    override func accessibilityPerformEscape() -> Bool { let was = cur; back(); return cur != was }
    /// Out of a race: the craft goes back to driving itself behind the menus.
    private func leave(_ to: String) { if to == "cup" { a.set(7, a.cup?.round ?? 0) }; a.demo(true); show(to) }
    func frame(_ s: [Float]) {
        if cur.isEmpty { return }; let ready = Int(s[63]) == a.pick[7]; if !frozen { chip?.isHidden = ready || !a.on }
        if ready, let map, !map.done { map.load() }; if cur == "results" && table != nil { refill(s) }
    }

    // ---- the gamepad's marker
    private weak var marked: Key?
    private var keys: [Key] { func all(_ v: UIView) -> [Key] { (v as? Key).map { [$0] } ?? v.subviews.flatMap(all) }; return all(self) }
    func mark(_ k: Key?) { marked?.marked = false; marked = k; k?.marked = true }
    func aim() { mark(primary ?? keys.first) }
    func press() { if let marked { marked.press() } else { aim() } }
    func move(_ dx: CGFloat, _ dy: CGFloat) {
        guard let m = marked else { aim(); return }; layoutIfNeeded(); let o = m.convert(m.bounds, to: self)
        func far(_ k: Key) -> CGFloat { // distance along the direction, with a sideways step counting double
            let r = k.convert(k.bounds, to: self), along = dx != 0 ? (r.midX-o.midX)*dx : (r.midY-o.midY)*dy; if along < 2 { return .infinity }
            let side = dx != 0 ? max(0, max(r.minY-o.maxY, o.minY-r.maxY)) : max(0, max(r.minX-o.maxX, o.minX-r.maxX)); return along+2*side+0.01*(dx != 0 ? abs(r.midY-o.midY) : abs(r.midX-o.midX))
        }
        if let k = keys.min(by: { far($0) < far($1) }), far(k).isFinite { mark(k) }
    }

    // ---- title, course and craft
    private func title() {
        back(0xe003161b, 0x8c03161b, Menus.CLEAR); let l = Line(down: true); l.add(Word("Saltwake", 70*u*100/1116, max: 70*u, wake: true), w: Line.wrap); l.add(strip(w: 70, size: 2, "Ride low. Ride the wake.", "4 courses", "4 craft", "8 racers"), w: 70*u, gap: 1.5*u); put(l, l: 6, t: H*0.15)
        put(rowOf(1.2, button("Race", true) { [unowned self] in a.set(5, 0); show("course") }, button("Championship") { [unowned self] in a.aim(a.cup?.round ?? 0); show("cup") }, button("Time trial") { [unowned self] in a.set(5, 1); show("course") }, button("Craft") { [unowned self] in show("craft") }, button("Settings") { [unowned self] in from = "title"; show("settings") }), l: 6, b: H*0.12)
        let b = a.prefs.float(forKey: "race\(a.pick[7]+1)"), t = a.prefs.float(forKey: "best\(a.pick[7]+1)")
        if b > 0 || t > 0 { let v = text((b > 0 ? "Best race on " : "Best lap on ")+a.course+"\n"+Hud.time(b > 0 ? b : t), 1.6, bold: true).right(); v.shade(u); put(v, r: 5, b: H*0.12+0.4) }
    }
    private func course() {
        back(Menus.SIDE, Menus.MID, Menus.CLEAR); let race = a.pick[5] == 0, k = a.pick[7]; head(a.course, 4.9, stack: true, strip(Menus.fact[k])).add(text(Menus.scene[k], 1.75), w: 46*u, gap: 1.4*u)
        let m = panel(2), c = CourseMap(u: u); map = c; m.add(c, w: 23*u, h: 12.6*u); put(m, t: 4.9, r: 6, w: 27); let r = a.prefs.float(forKey: "race\(k+1)"), t = a.prefs.float(forKey: "best\(k+1)")
        m.add(text((race ? "Best race "+(r > 0 ? Hud.time(r) : "not set yet") : "Best lap "+(t > 0 ? Hud.time(t) : "not set yet"))+"\nCraft: "+a.craft, 1.75, bold: true), gap: u)
        if race { put(tabs(6) { [unowned self] i in a.set(6, i); show("course") }, r: 6, b: H*0.1+6.3); rivals(H*0.1+8) }
        put(tabs(7) { [unowned self] i in if i == a.pick[7] { return }; a.set(7, i); a.demo(true); show("course") }, l: 6, b: H*0.1)
        put(rowOf(1.2, button("Back") { [unowned self] in show("title") }, button(race ? "Start race" : "Start lap", true) { [unowned self] in a.inCup = false; begin() }), r: 6, b: H*0.1)
    }
    private func rivals(_ b: CGFloat) { let q = text("Rivals", 1.75, bold: true); q.shade(u); put(q, r: 37, b: b) }
    private func begin() { if a.prefs.bool(forKey: "seen") { a.race() } else { show("help") } }
    private func craft() {
        back(Menus.SIDE, Menus.MID, Menus.CLEAR); let k = a.pick[8], col = Game.TEAM[Game.OWN[k]], u = u; head(a.craft, 7, strip(col: col, Menus.look[k])); let l = panel(2.2)
        for (n, v) in zip(["Top speed", "Pick-up", "Turning", "Charge"], Menus.bars[k]) {
            let r = Line(down: false); r.centred = true; r.add(text(n, 1.75, bold: true), w: 9.5*u); r.isAccessibilityElement = true; r.accessibilityLabel = "\(n) \(v) of 100"
            r.add(Cells { c, b in let k = 1.05*u, g = 0.25*u, n = Int((b.width+g)/(k+g)); for i in 0..<max(0, n) { c.setFillColor(rgb(Double(i)+0.5 < Double(v)/100*Double(n) ? col : 0x38ffffff).cgColor); c.fill(CGRect(x: CGFloat(i)*(k+g), y: 0, width: k, height: b.height)) } }, h: 1.1*u, weight: 1); l.add(r, h: 3.1*u)
        }
        put(l, l: 6, b: H*0.1, w: 36); put(tabs(8, down: true, w: 17) { [unowned self] i in a.set(8, i); a.demo(false); show("craft") }, t: 4.9, r: 6)
        put(rowOf(1.2, button("Back") { [unowned self] in show("title") }, button("Use this craft", true) { [unowned self] in show("course") }), r: 6, b: H*0.1)
    }

    // ---- pause and help
    private func pause() {
        back(Menus.SIDE, Menus.MID, 0x3303161b); let r = a.hud.s[17] > 0, lap = max(1, Int(a.hud.s[5])); head("Paused", 4.9, r ? strip(a.course, "Lap \(min(lap, 3)) of 3", Hud.nth(Int(a.hud.s[18]))) : strip(a.course, "Lap \(lap)")); let l = Line(down: true)
        func add(_ s: String, _ hot: Bool, _ run: @escaping () -> Void) { l.add(button(s, hot ? HOT : PAN, hot ? DARK : WHITE, 2.2, 0, left: true, run: run), w: 22*u, gap: l.items.isEmpty ? 0 : 0.8*u) }
        add("Carry on", true) { [unowned self] in a.play() }; add("Start again", false) { [unowned self] in a.race() }; add("Settings", false) { [unowned self] in from = "pause"; show("settings") }; add(r ? "Leave race" : "Leave", false) { [unowned self] in leave(a.inCup ? "cup" : "title") }
        put(l, l: 6, b: H*0.1); put(tips(), t: 4.9, r: 6, w: 44)
    }
    private func tips() -> Line {
        let l = panel(2.2, 1.6), tilt = a.tilting, pad = a.pad, auto = a.pick[13] == 1, hand = a.pick[12] == 1 ? "right" : "left"
        let steer = pad ? "Left stick, or left and right on the cross." : tilt ? "Turn the phone like a wheel. However you hold it at the start is straight ahead." : "Slide your \(hand) thumb left and right."
        let speed = auto ? "The craft speeds up by itself." : pad ? "Hold the left trigger to slow." : tilt ? "Hold and pull your \(hand) thumb down to slow." : "Pull your \(hand) thumb down to slow."
        let all: [(String, String)] = [("Steer", steer), ("Speed", speed), ("Skim", (pad ? "Hold A or the right trigger to" : "Hold to")+" drop low and charge. You go faster, but steer less sharply."), ("Surge", (pad ? "X: spend" : "Spend")+" a full charge on speed."), ("Swell", (pad ? "Y: or send" : "Or send")+" a wave ahead that rocks other craft."), ("Shell", (pad ? "B: or take" : "Or take")+" the next hit without harm."), ("Current", "Stay on the blue band as it drifts across the road and it carries you along."), ("Watch for", "Green strips boost you. No rail means you can fall. Red wreckage breaks the craft.")]
        for (n, v) in all { let r = Line(down: false); r.pad = room(0, 0.45); r.add(text(n, 1.55, HOT, bold: true), w: 8.6*u); r.add(text(v, 1.55), weight: 1); l.add(r) }; return l
    }
    private func help() {
        back(Menus.SIDE, Menus.MID, 0x3303161b); head("How to ride", 4.9, strip("Pause any time to read this again")); put(tips(), t: 4.9, r: 6, w: 44)
        put(rowOf(1.2, button("Start", true) { [unowned self] in a.prefs.set(true, forKey: "seen"); a.race() }, button("Back") { [unowned self] in show(a.inCup ? "cup" : "course") }), l: 6, b: H*0.1)
    }

    // ---- settings: tap a row to step through its choices
    private func settings() {
        back(0xb303161b, 0xb303161b); let l = panel(2.4, 1.3), t = Line(down: false), c = Line(down: false); t.centred = true; t.add(Word("Settings", 3.4*u, max: 45*u)); t.add(Thin(), weight: 1); t.add(button("Done", true) { [unowned self] in show(from) }); l.add(t); l.add(c, weight: 1, gap: 0.9*u)
        for (s, set) in Menus.set.enumerated() { let v = Line(down: true); c.add(v, h: Line.match, weight: 1, gap: s > 0 ? 3*u : 0); for (i, k) in set.enumerated() { v.add(option(k), weight: 1, gap: i > 0 ? 0.4*u : 0) } }
        put(l, l: 6, t: 2.2, w: 88, h: H-4.4)
    }
    private func option(_ k: Int) -> Key {
        let r = Line(down: false), none = k == 4 && !a.canTilt, n = k < 0 ? "Picture" : Game.OPT[k][0], v = text(" ", 1.75, bold: true), u = u, a = a; r.centred = true; r.pad = room(1.4, 0); r.add(text(n, 1.75), weight: 1); r.add(v)
        let d = Cells { c, b in let n = k < 0 || none ? 0 : Game.OPT[k].count-1; if n < 2 { return }; let g = 0.3*u, w = (b.width-g*CGFloat(n-1))/CGFloat(n); for i in 0..<n { c.setFillColor(rgb(i == a.pick[k] ? HOT : 0x40ffffff).cgColor); c.fill(CGRect(x: CGFloat(i)*(w+g), y: 0, width: w, height: b.height)) } }; r.add(d, w: 5*u, h: 0.8*u, gap: 1.4*u)
        func value() -> String { if k < 0 { let on = (a.fx & (1<<Game.FX.count)-1).nonzeroBitCount; return on == Game.FX.count ? "60, all effects" : "60, \(on) effects" }; return none ? "Touch" : Game.OPT[k][a.pick[k]+1] }
        weak var held: Key?; func paint() { v.set(value()); r.setNeedsLayout(); d.setNeedsDisplay(); held?.accessibilityLabel = n; held?.accessibilityValue = value() }
        let key = Key("o\(k)", body: r, col: 0x1affffff, tl: 0, br: 0, edge: 0.38*u) { [unowned self] in if k < 0 { show("effects"); return }; if none { return }; a.set(k, (a.pick[k]+1)%(Game.OPT[k].count-1)); if k == 11 { a.shake(45, 200) }; paint() }
        held = key; paint(); return key
    }
    private func effects() {
        back(0x8003161b, 0x8003161b); let l = panel(1.6, 1.2), t = Line(down: false), cols = 5; t.centred = true; t.add(Word("Effects", 3.2*u, max: 40*u)); t.add(Thin(), weight: 1)
        t.add(rowOf(0.8, button("All on") { [unowned self] in a.setFx(-1); show("effects") }, button("All off") { [unowned self] in a.setFx(0); show("effects") }, button("Done", true) { [unowned self] in show("settings") })); l.add(t)
        for row in stride(from: 0, to: Game.FX.count, by: cols) {
            let r = Line(down: false); l.add(r, weight: 1, gap: 0.45*u)
            for i in row..<row+cols {
                let gap = i > row ? 0.45*u : 0; if i >= Game.FX.count { r.add(Thin(), weight: 1, gap: gap); continue }
                let on = a.fx>>i&1 != 0, b = button(Game.FX[i], on ? WHITE : 0x1affffff, on ? Menus.INK : WHITE, 0, 0, size: 1.5, side: 0.6) { [unowned self] in a.setFx(a.fx ^ 1<<i); show("effects") }; b.least = 0; b.accessibilityValue = on ? "On" : "Off"; r.add(b, h: Line.match, weight: 1, gap: gap)
            }
        }
        put(l, l: 4, t: 1.8, w: 92, h: H-3.6)
    }

    // ---- results and championship
    private func tableRow(_ i: Int, _ name: String, _ val: String, _ dot: UInt32, _ me: Bool) -> Line {
        let r = Line(down: false), ink = me ? DARK : WHITE, c = Slab(); r.centred = true; r.pad = room(2, 0); r.backgroundColor = rgb(me ? HOT : i%2 == 0 ? Menus.FAINT : 0); r.add(text("\(i+1)", 1.75, ink, bold: true), w: 3*u); c.fill(me ? DARK : dot, 0.6*u); r.add(c, w: u, h: 1.6*u)
        r.add(text(name, 1.75, ink, bold: me), weight: 1, gap: 1.2*u); r.add(text(val, 1.75, ink, bold: true)); r.isAccessibilityElement = true; r.accessibilityLabel = "\(i+1), \(name), \(val)"; return r
    }
    private func sheet() -> Line { let l = Line(down: true); l.fill(PAN, 0, 2.6*u); l.clips = true; return put(l, t: 4.9, r: 6, w: 42) }
    private func results() {
        back(Menus.SIDE, Menus.MID, Menus.CLEAR); head(Menus.nth[a.place]+" place", 4.9, stack: true, strip(a.course, a.inCup ? "Round \(a.cup?.done ?? 1) of 4" : "3 laps")); shownOrder = nil; table = sheet()
        let l = Line(down: true); l.add(Word(Hud.time(a.raceLap), 3.4*u, max: 40*u), w: Line.wrap); l.add(text(a.lapNote, 1.6, bold: true), w: Line.wrap, gap: u); put(l, l: 6, t: H*0.54)
        put(a.inCup ? rowOf(1.2, button("Standings", true) { [unowned self] in leave("cup") }) : rowOf(1.2, button("Race again", true) { [unowned self] in a.race() }, button("Courses") { [unowned self] in leave("course") }, button("Title") { [unowned self] in leave("title") }), l: 6, b: H*0.1); refill(a.hud.s)
    }
    private func refill(_ s: [Float]) {
        let o = (0..<8).map { Int(s[28+$0]) }+(0..<8).map { Int(s[36+$0]*100) }; if o == shownOrder { return }; shownOrder = o; guard let table else { return }; table.clear(); let mine = Int(s[64])
        for i in 0..<8 { let w = o[i], t = s[36+i]; table.add(tableRow(i, a.name(w, mine), t <= 0 ? "Still racing" : Hud.time(t), Game.tint(w, mine), w == 0), h: 3.55*u) }; setNeedsLayout(); if a.inCup { a.score(s) }
    }
    private func cup() {
        back(Menus.SIDE, Menus.MID, Menus.CLEAR); let c = a.cup, n = c?.done ?? 0, over = n == 4, craft = c?.craft ?? a.pick[8], level = c?.level ?? 0, order = c?.standing() ?? Array(0..<8), pts = c?.points() ?? [Int](repeating: 0, count: 8), me = order.firstIndex(of: 0) ?? 0
        head(over ? me == 0 ? "Champion" : Menus.nth[me]+" overall" : "Round \(n+1)", 4.9, stack: over && me > 0, strip(over ? "Championship finished" : "Championship", over ? "\(pts[0]) points" : Game.OPT[7][n+1])); let l = sheet()
        for (i, w) in order.enumerated() { let got = c?.last(w) ?? 0; l.add(tableRow(i, a.name(w, craft), "\(pts[w])"+(got > 0 ? "  (+\(got))" : ""), Game.tint(w, craft), w == 0), h: 3.55*u) }
        let note = n == 0 ? "Four courses, one race on each, against the same seven rivals. Points for each race: 10, 8, 6, 5, 4, 3, 2 and 1. You keep the same craft and rivals throughout, and can stop after any round.\n\nCraft: "+a.craft : over ? "That is all four courses. Rivals: "+Game.OPT[6][level+1]+"." : "Craft: "+Game.OPT[8][craft+1]+"\nRivals: "+Game.OPT[6][level+1]+"\nSaved after every round, so you can stop here."
        put(text(note, 1.75), l: 6, t: 16.6, w: 40); if n == 0 { rivals(H*0.1+1.7); put(tabs(6) { [unowned self] i in a.set(6, i); show("cup") }, r: 6, b: H*0.1) }
        let back = button("Back") { [unowned self] in show("title") }, go = button(over ? "New championship" : "Start round \(n+1)", true) { [unowned self] in if over { a.keepCup(nil); a.aim(0); show("cup") } else { a.round(); begin() } }
        if n == 0 || over { put(rowOf(1.2, go, back), l: 6, b: H*0.1) } else { put(rowOf(1.2, go, back, button(sure ? "Tap again to clear" : "Start over") { [unowned self] in if sure { a.keepCup(nil); sure = false } else { sure = true }; show("cup") }), l: 6, b: H*0.1) }
    }
}
