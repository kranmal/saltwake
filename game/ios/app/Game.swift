import AVFoundation
import CoreHaptics
import CoreMotion
import GameController
import UIKit

/// The 3D picture; main.cpp draws into its layer.
private final class Picture: UIView {
    override class var layerClass: AnyClass { CAMetalLayer.self }
    var metal: CAMetalLayer { layer as! CAMetalLayer }
}
/// Pause for VoiceOver, which cannot see the drawn button.
private final class PauseSpot: UIView { var run: () -> Void = {}; override func accessibilityActivate() -> Bool { run(); return true } }

/// The screen: the 3D picture underneath, the race display and touch controls on top, and the menus above that. The counterpart of MainActivity.java.
final class Game: UIViewController {
    static let OPT = [["Steering","Soft","Normal","Sharp"],["Steering help","Off","Some","More"],["Camera shake","Off","Low","Full"],["Motion blur","Low","Medium","Full"],["Steer with","Touch","Tilt"],["Play","Race","Time trial"],["Rivals","Easy","Medium","Hard"],["Course","Pale Harbour","Blue Shelf","Lantern Deep","Harbour Night"],["Craft","Petrel","Skua","Tern","Gannet"],["Music","Off","Low","Full"],["Sounds","Off","Low","Full"],["Vibration","Off","On"],["Left-handed","Off","On"],["Automatic speed","Off","On"],["Boost effects","Off","Low","Full"]]
    static let WHO = ["You","Marram","Skerry","Kelda","Brine","Holm","Fathom","Sedge"], TEAM: [UInt32] = [0xffff6f47,0xff5fa8d8,0xffe0a83a,0xff69b878,0xffc46bb0,0xffd8d4cc,0xff45c4b8,0xff9aa0ae]
    static let FX = ["Procedural noise","Wave shader","Normal maps","Ambient occlusion","HDRI sky","Soft shadows","Planar reflection","Subsurface light","Particles","Volumetric light","Color grade","Erosion noise","PBR materials","Air scattering","Volumetric clouds","Roughness maps","Shadow map","Global illumination","Screen reflections","Instancing (gulls)","Direct lighting","Dynamic shadows","Clear coat","Unlit signs","Wet road","Fine geometry","Modular facades","Landmarks","Motion blur"]
    static let OWN = [0, 6, 2, 4], DEF = [1,1,1,1,0,0,0,0,0,2,2,1,0,1,2]
    private static let VAL: [[Float]] = [[0.8,1,1.25],[0,0.5,0.8],[0,0.5,1],[0.25,0.5,0.8]], LOUD: [Float] = [0,0.4,1], GLOW: [Float] = [0,0.5,1]
    private static let full: Float = 24, dead: Float = 1

    private let args = Game.parse(), store: String?, picture = Picture(), spot = PauseSpot(); private(set) var hud: Hud!, menus: Menus!
    let prefs: UserDefaults; private(set) var pick = Game.DEF, fx = -1, paused = true, on = false, calm = false, place = 0, raceLap: Float = 0, lapNote = "", cup: Cup?
    private(set) var auto = false; var inCup = false, pad = false, centred = false; private(set) var low = false
    private var scored = false, front = false, seen = CGSize.zero, taken = false, clock: CADisplayLink?
    // main.cpp starts and stops on a queue of its own, because stopping waits for the picture in hand; only that queue touches owner
    private let engine = DispatchQueue(label: "saltwake.engine", qos: .userInitiated); private final class Owner { var id: Int32 = 0 }; private let owner = Owner()

    init() {
        store = args["store"]; prefs = store.flatMap { UserDefaults(suiteName: "saltwake-"+$0) } ?? .standard; super.init(nibName: nil, bundle: nil)
        for i in pick.indices { pick[i] = min(Game.OPT[i].count-2, max(0, prefs.object(forKey: "o\(i)") as? Int ?? Game.DEF[i])) }; fx = prefs.object(forKey: "fx") as? Int ?? -1; cup = Cup(prefs.string(forKey: "cup") ?? "")
    }
    required init?(coder: NSCoder) { fatalError() }

    /// Your colour goes with your craft; a rival who had it takes the spare one.
    static func tint(_ w: Int, _ mine: Int) -> UInt32 { let own = OWN[mine&3]; return TEAM[w == 0 ? own : w == own ? 0 : w&7] }
    func name(_ w: Int, _ mine: Int) -> String { Game.WHO[w&7]+", "+Game.OPT[8][(mine+w)%4+1] }
    var course: String { Game.OPT[7][pick[7]+1] }
    var craft: String { Game.OPT[8][pick[8]+1] }

    // ---- the screen
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }
    override var prefersStatusBarHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all } // both thumbs work near the edges
    override func viewDidLoad() {
        super.viewDidLoad(); view.backgroundColor = .black; hud = Hud(self); menus = Menus(self); [picture, hud, spot, menus].forEach { view.addSubview($0) }
        spot.isUserInteractionEnabled = false; spot.isAccessibilityElement = true; spot.accessibilityLabel = "Pause"; spot.accessibilityTraits = .button; spot.run = { [unowned self] in stop() }
        calm = UIAccessibility.isReduceMotionEnabled || args["calm"] == "true"; let was = prefs.bool(forKey: "calm")
        if calm && !was { for i in [2, 3, 14] { pick[i] = 0; prefs.set(0, forKey: "o\(i)") }; say("Less motion, to match your phone. Change it in Settings.") }; if calm != was { prefs.set(calm, forKey: "calm") }
        for i in 0..<4 { sw_best(Int32(i), prefs.float(forKey: "best\(i+1)")) }; watch(); stayOn(false); apply(); demo(true)
        let c = CADisplayLink(target: self, selector: #selector(tick)); c.preferredFrameRateRange = CAFrameRateRange(minimum: 60, maximum: 60, preferred: 60); c.add(to: .main, forMode: .common); clock = c
    }
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews(); let s = view.bounds.size; if s.width <= s.height || s == seen { return }; let again = on; seen = s; [picture, hud, menus].forEach { $0.frame = view.bounds }; let u = s.width/100; spot.frame = CGRect(x: s.width-9*u, y: 1.6*u, width: 5.6*u, height: 5.6*u)
        let k = view.window?.screen.scale ?? traitCollection.displayScale; picture.metal.contentsScale = k; picture.metal.drawableSize = CGSize(width: s.width*k, height: s.height*k); picture.metal.isOpaque = true; menus.size(s)
        if again { halt() }; start(); if !taken { taken = true; menus.show("title"); take() }
    }
    private func start() {
        if !front || on || seen == .zero { return }; on = true; hud.course = nil; let layer = picture.metal, path = Bundle.main.bundlePath, owner = owner
        engine.async { owner.id = sw_begin(Unmanaged.passUnretained(layer).toOpaque(), path) }
    }
    private func halt(_ then: @escaping () -> Void = {}) { if !on { then(); return }; on = false; let owner = owner; engine.async { sw_halt(owner.id); DispatchQueue.main.async(execute: then) } }

    // ---- coming and going
    func comeForward() { front = true; start(); theirs = AVAudioSession.sharedInstance().isOtherAudioPlaying; hushed = false; if theirs && pick[9] > 0 { say("Your own music is playing, so the game's music is off.") }; volume(); sound() }
    func resume() { sense(); sw_awake(); haptics.async { [bump] in bump.start() }; if paused && !menus.frozen { sw_pause(calm && menus.cur != "results") } }
    func step() { motion.stopDeviceMotionUpdates(); stop(); sw_pause(true); save() }
    func goBack() {
        front = false; var id = UIBackgroundTaskIdentifier.invalid; let end = { if id != .invalid { UIApplication.shared.endBackgroundTask(id); id = .invalid } }; id = UIApplication.shared.beginBackgroundTask(expirationHandler: end)
        audio.async { sw_sound(false); try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }; halt(end)
    }
    private func watch() {
        let c = NotificationCenter.default; func on(_ n: Notification.Name, _ f: @escaping (Notification) -> Void) { c.addObserver(forName: n, object: nil, queue: .main, using: f) }
        func heat() { sw_heat(Int32(ProcessInfo.processInfo.thermalState.rawValue)) }; heat(); on(ProcessInfo.thermalStateDidChangeNotification) { _ in heat() }
        on(AVAudioSession.interruptionNotification) { [unowned self] n in
            let began = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt == AVAudioSession.InterruptionType.began.rawValue; hushed = began; volume(); if began { stop() } else { sound(again: true) }
        }
        on(AVAudioSession.routeChangeNotification) { [unowned self] n in if n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue { hushed = true; volume(); stop() } }
        on(AVAudioSession.silenceSecondaryAudioHintNotification) { [unowned self] n in if theirs, n.userInfo?[AVAudioSessionSilenceSecondaryAudioHintTypeKey] as? UInt == AVAudioSession.SilenceSecondaryAudioHintType.end.rawValue { theirs = false; volume(); sound() } }
        on(AVAudioSession.mediaServicesWereResetNotification) { [unowned self] _ in sound(again: true); audio.async { sw_sound_reset() } }
        on(.GCControllerDidConnect) { [unowned self] n in (n.object as? GCController).map(plug) }; GCController.controllers().forEach(plug)
        on(.GCControllerDidDisconnect) { [unowned self] _ in if pad && !GCController.controllers().contains(where: { $0.extendedGamepad != nil }) { pad = false; padOff(); stop() } }
    }

    // ---- sound: your own music, a call or another app always comes first
    private let audio = DispatchQueue(label: "saltwake.audio"); private var theirs = false, hushed = false
    private func volume() { sw_levels(theirs || hushed ? 0 : Game.LOUD[pick[9]], hushed ? 0 : Game.LOUD[pick[10]], args["quiet"] == "true") }
    private func sound(again: Bool = false) {
        if !front { return }; let mix = theirs || pick[9] == 0
        audio.async { let s = AVAudioSession.sharedInstance(); if again { sw_sound(false) }; do { try s.setCategory(mix ? .ambient : .soloAmbient); try s.setActive(true) } catch { NSLog("saltwake: no sound session: %@", "\(error)") }; sw_sound(true) }
    }

    // ---- what the menus do
    func set(_ i: Int, _ v: Int) { pick[i] = v; prefs.set(v, forKey: "o\(i)"); if i == 9 { theirs = false; sound() }; if i == 4 { sense() }; apply() }
    func setFx(_ v: Int) { fx = v; prefs.set(v, forKey: "fx"); apply() }
    private lazy var folder: String = { let f = FileManager.default, u = f.urls(for: store == nil ? .applicationSupportDirectory : .cachesDirectory, in: .userDomainMask)[0]; try? f.createDirectory(at: u, withIntermediateDirectories: true); return u.path }()
    private func apply() { volume(); sw_tune(Game.VAL[0][pick[0]], Game.VAL[1][pick[1]], Game.VAL[2][pick[2]], Game.GLOW[pick[14]]); sw_effects(Int32(truncatingIfNeeded: fx), Game.VAL[3][pick[3]]); sw_setup(inCup || pick[5] == 0, Int32(pick[6]), Int32(pick[7]), Int32(pick[8]), folder) }
    /// The craft drives itself behind the menus. all: start the scene again, on the chosen course; otherwise only change the craft.
    func demo(_ all: Bool) { apply(); sw_command(all ? 5 : 6); sw_pause(calm) }
    func race() { apply(); scored = false; sw_command(1); hud.wipe(); play() }
    func play() { if hushed { hushed = false; volume(); sound(again: true) }; paused = false; centred = false; hud.steer = 0; hud.slow = 0; padOff(); stayOn(true); sw_camera(0); menus.hide(); sw_pause(false) }
    func stop() { if paused { return }; paused = true; sw_pause(true); stayOn(false); padOff(); hud.reset(); menus.show("pause") }
    /// The screen stays on only while you race, or for the whole of a test.
    private func stayOn(_ y: Bool) { UIApplication.shared.isIdleTimerDisabled = y || store != nil }
    private func say(_ s: String) {
        let t = Label(s, 15, WHITE, .medium), l = Line(down: false); l.fill(0xf006181d, 0, 14); l.pad = UIEdgeInsets(top: 9, left: 16, bottom: 9, right: 16); l.add(t); l.isUserInteractionEnabled = false
        DispatchQueue.main.asyncAfter(deadline: .now()+0.6) { [self] in
            let b = view.bounds, k = l.sizeThatFits(CGSize(width: b.width*0.8, height: .infinity)); l.frame = CGRect(x: (b.width-k.width)/2, y: b.height*0.03, width: k.width, height: k.height); view.addSubview(l); UIAccessibility.post(notification: .announcement, argument: s)
            UIView.animate(withDuration: 0.3, delay: 4, options: [], animations: { l.alpha = 0 }) { _ in l.removeFromSuperview() }
        }
    }

    // ---- championship and records
    func aim(_ course: Int) { if pick[7] != course { set(7, course); demo(true) } }
    func round() { let c = cup.flatMap { $0.done == 0 ? nil : $0 } ?? Cup(craft: pick[8], level: pick[6]); cup = c; inCup = true; pick[7] = c.round; pick[8] = c.craft; pick[6] = c.level }
    func keepCup(_ c: Cup?) { cup = c; if let c { prefs.set(c.text, forKey: "cup") } else { prefs.removeObject(forKey: "cup") } }
    /// Rivals still on the road when you finish keep racing, so the round's order is kept up to date until you leave.
    func score(_ s: [Float]) { guard var c = cup else { return }; let r = (0..<8).map { String(Int(s[28+$0])) }.joined(); if !scored { if c.done > 3 { return }; c.rounds.append(r); scored = true } else { c.rounds[c.done-1] = r }; keepCup(c) }
    func finished(_ s: [Float]) {
        place = (0..<8).first { Int(s[28+$0]) == 0 } ?? 0; raceLap = s[65]; let c = Int(s[63])+1, was = prefs.float(forKey: "rlap\(c)"), old = prefs.float(forKey: "race\(c)")
        lapNote = was <= 0 ? "Your best lap" : raceLap < was ? String(format: "Your best lap, %.2f s faster than before", was-raceLap) : String(format: "Your best lap, %.2f s off your record", raceLap-was)
        if !auto || store != nil { if raceLap > 0 && (was <= 0 || raceLap < was) { prefs.set(raceLap, forKey: "rlap\(c)") }; if s[66] > 0 && (old <= 0 || s[66] < old) { prefs.set(s[66], forKey: "race\(c)") } }
        if inCup { score(s) }; paused = true; stayOn(false); padOff(); hud.reset(); menus.show("results")
    }
    func save() { if auto && store == nil { return }; var s = [Float](repeating: 0, count: 96); _ = sw_state(&s); if s[8] > 0 && s[63] >= 0 { prefs.set(s[8], forKey: "best\(Int(s[63])+1)") } }

    // ---- for tests: "--auto true", "--course 2" and so on after the app's name
    private static func parse() -> [String: String] { var r = [String: String](), k: String?; for a in ProcessInfo.processInfo.arguments.dropFirst() { if a.hasPrefix("--") { k = String(a.dropFirst(2)) } else if let n = k { r[n] = a; k = nil } }; return r }
    private var force: Float?
    private func take() {
        func int(_ k: String) -> Int? { args[k].flatMap(Int.init) }; if args["quiet"] != nil { volume() }; if let v = int("fx") { sw_effects(Int32(truncatingIfNeeded: v), Game.VAL[3][pick[3]]) }
        if let v = args["steer"].flatMap(Float.init) { force = v; DispatchQueue.main.async { [self] in play(); hud.tilt(v) } }
        if let v = int("craft") { pick[8] = v&3 }; if let v = int("course") { pick[7] = v&3 }
        if let k = int("race") { inCup = false; pick[5] = k > 0 ? 0 : 1; pick[6] = min(2, max(0, k-1)); apply(); sw_command(1); hud.wipe() } else if int("course") != nil || int("craft") != nil { demo(true) }
        if let s = args["screen"] { menus.from = "title"; menus.show(s) }; if args["auto"] == "true" { auto = true; sw_autopilot(true); DispatchQueue.main.async { [self] in play() } }
        if let b = args["best"].flatMap(Float.init) { prefs.set(b, forKey: "best\(pick[7]+1)"); sw_best(Int32(pick[7]), b); sw_command(2) }; if let c = int("cmd") { sw_command(Int32(c)) }
    }

    // ---- once for every picture on the screen
    @objc private func tick() { if !front { return }; lean(); hud.frame(); spot.isHidden = paused }

    // tilt steering: gravity says how far the phone is turned like a wheel; however it is held at the start counts as straight ahead
    private let motion = CMMotionManager(); private var centre: Float = 0
    var canTilt: Bool { motion.isDeviceMotionAvailable }
    var tilting: Bool { pick[4] == 1 && canTilt && !pad }
    private func sense() { if pick[4] == 1 && canTilt { motion.deviceMotionUpdateInterval = 1/60; motion.startDeviceMotionUpdates() } else { motion.stopDeviceMotionUpdates() } }
    private func lean() {
        if paused || !tilting || force != nil { return }; guard let g = motion.deviceMotion?.gravity else { return }; let left = view.window?.windowScene?.effectiveGeometry.interfaceOrientation == .landscapeLeft
        let v = Float(asin(max(-1, min(1, left ? g.y : -g.y)))*180 / .pi); if !centred { centre = max(-35, min(35, v)); centred = true }
        var d = v-centre; d = abs(d) < Game.dead ? 0 : d-(d < 0 ? -Game.dead : Game.dead); hud.tilt(max(-1, min(1, d/(Game.full-Game.dead))))
    }

    // ---- vibration
    private let haptics = DispatchQueue(label: "saltwake.haptics"), bump = Bump()
    private final class Bump { // used only on the haptics queue
        private var engine: CHHapticEngine?
        func start() { if engine == nil && CHHapticEngine.capabilitiesForHardware().supportsHaptics { engine = try? CHHapticEngine(audioSession: .sharedInstance()); engine?.playsHapticsOnly = true; engine?.isAutoShutdownEnabled = true }; try? engine?.start() }
        func play(_ ms: Int, _ a: Int) { start(); let e = CHHapticEvent(eventType: .hapticContinuous, parameters: [.init(parameterID: .hapticIntensity, value: Float(a)/255), .init(parameterID: .hapticSharpness, value: 0.5)], relativeTime: 0, duration: Double(ms)/1000); if let p = try? CHHapticPattern(events: [e], parameters: []) { try? engine?.makePlayer(with: p).start(atTime: 0) } }
    }
    func shake(_ ms: Int, _ a: Int) { if pick[11] == 1 { haptics.async { [bump] in bump.play(ms, a) } } }
    func buzz(_ ev: Int) { for (bits, ms, a) in [(16, 220, 255), (8, 120, 180), (1|64|8192|16384|65536, 45, 220), (4|2, 60, 120), (128|1024, 35, 140), (256|512, 18, 90)] where ev & bits != 0 { shake(ms, a); return } }

    // ---- gamepad: the stick or cross steers; A or the right trigger skims; X, Y and B spend the charge; the left trigger slows when automatic speed is off
    private struct Pressed { var a = false, b = false, x = false, y = false, r1 = false, menu = false, dx: CGFloat = 0, dy: CGFloat = 0 }
    private var last = Pressed()
    func padOff() { low = false }
    func touched() { sw_awake(); menus?.mark(nil) }
    private func plug(_ c: GCController) { c.extendedGamepad?.valueChangedHandler = { [weak self] g, _ in self?.ride(g) } }
    private func ride(_ g: GCExtendedGamepad) {
        sw_awake(); let sx = g.leftThumbstick.xAxis.value, sy = g.leftThumbstick.yAxis.value, cx = g.dpad.xAxis.value, cy = g.dpad.yAxis.value, was = last
        var n = Pressed(a: g.buttonA.isPressed, b: g.buttonB.isPressed, x: g.buttonX.isPressed, y: g.buttonY.isPressed, r1: g.rightShoulder.isPressed, menu: g.buttonMenu.isPressed)
        if abs(cx) > 0.5 { n.dx = cx > 0 ? 1 : -1 } else if abs(cy) > 0.5 { n.dy = cy > 0 ? -1 : 1 } else if abs(sx) > 0.6 && abs(sx) > abs(sy) { n.dx = sx > 0 ? 1 : -1 } else if abs(sy) > 0.6 { n.dy = sy > 0 ? -1 : 1 }; last = n
        let pressed = n.a || n.b || n.x || n.y || n.r1 || n.menu || n.dx != 0 || n.dy != 0; if pressed { pad = true }
        if n.menu && !was.menu { if !paused { stop() } else if menus.cur == "pause" { play() } else { menus.press() }; return }
        if paused { if n.b && !was.b { menus.back() } else if n.a && !was.a { menus.press() } else if (n.dx != 0 || n.dy != 0) && (n.dx != was.dx || n.dy != was.dy) { menus.move(n.dx, n.dy) }; return }
        var a = abs(sx); a = a < 0.1 ? 0 : min(1, (a-0.1)/0.85); low = g.rightTrigger.value > 0.35; if a > 0 || low || g.leftTrigger.value > 0.1 { pad = true }; if !pad { return }
        if n.a != was.a || n.r1 != was.r1 { hud.padSkim = n.a || n.r1 }; let duel = hud.s[17] > 0
        for (now, old, kind) in [(n.x, was.x, 0), (n.y, was.y, 1), (n.b, was.b, 2)] where now != old { hud.padSpend = now && (kind == 0 || duel) ? kind : -1 }
        hud.steer = abs(cx) > 0.5 ? (cx > 0 ? 1 : -1) : (sx < 0 ? -1 : 1)*a*(0.55+0.45*a); hud.slow = g.leftTrigger.value; hud.send()
    }
}
