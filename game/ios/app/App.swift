import UIKit

@main final class App: UIResponder, UIApplicationDelegate {
    func application(_ a: UIApplication, configurationForConnecting s: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration { let c = UISceneConfiguration(name: nil, sessionRole: s.role); c.delegateClass = Stage.self; return c }
}

/// Any touch counts as someone being there, which keeps the picture at full speed.
private final class Glass: UIWindow { override func sendEvent(_ e: UIEvent) { if e.type == .touches, e.allTouches?.contains(where: { $0.phase == .began }) == true { (rootViewController as? Game)?.touched() }; super.sendEvent(e) } }

final class Stage: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?; private let game = Game()
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) { guard let s = scene as? UIWindowScene else { return }; let w = Glass(windowScene: s); w.overrideUserInterfaceStyle = .dark; w.rootViewController = game; window = w; w.makeKeyAndVisible() }
    func sceneWillEnterForeground(_ scene: UIScene) { game.comeForward() }
    func sceneDidBecomeActive(_ scene: UIScene) { game.resume() }
    func sceneWillResignActive(_ scene: UIScene) { game.step() }
    func sceneDidEnterBackground(_ scene: UIScene) { game.goBack() }
}
