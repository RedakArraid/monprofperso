import SwiftUI

private struct NotifItem: Identifiable { let id = UUID(); let icon: String; let green: Bool; let text: String; let time: String; let unread: Bool }

private func notifSymbol(_ key: String) -> String {
    switch key {
    case "chat": return "bubble.left.and.bubble.right.fill"
    case "wallet": return "creditcard.fill"
    case "seal": return "checkmark.seal.fill"
    case "gift": return "gift.fill"
    default: return "calendar"
    }
}
struct NotificationsScreen: View {
    @EnvironmentObject var router: Router
    @State private var notifs: [NotificationDTO] = []
    @State private var loading = true
    @State private var failed = false
    @State private var marking = false
    @State private var markError: String?

    private func route(_ key: String) -> Route {
        switch key { case "chat": return .messaging; case "wallet": return .wallet; case "gift": return .referral; default: return .myCourses }
    }
    private func reload() async {
        loading = true
        failed = false
        defer { loading = false }
        do { notifs = try await ApiClient.shared.notifications() }
        catch { notifs = []; failed = true }
    }
    private func markAllRead() async {
        marking = true
        markError = nil
        defer { marking = false }
        do {
            try await ApiClient.shared.markNotificationsRead()
            await reload()
        } catch { markError = error.localizedDescription }
    }
    var body: some View {
        AkScreen(ignoresBottom: true) {
            HStack {
                Text("Notifications").font(AkFont.schibstedExtra(23)).foregroundColor(Ak.ink)
                Spacer()
                Button("Tout lire") { Task { await markAllRead() } }
                    .font(AkFont.bold(12.5)).tint(Ak.green)
                    .disabled(loading || marking || !notifs.contains(where: \.unread))
            }.padding(.horizontal, 22).padding(.vertical, 8)
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    if let markError { Text(markError).font(AkFont.regular(13)).foregroundColor(Ak.muted) }
                    if loading { ProgressView("Chargement des notifications…") }
                    else if failed { OfflineBanner { Task { await reload() } } }
                    else if notifs.isEmpty { Text("Aucune notification pour le moment.").font(AkFont.regular(13)).foregroundColor(Ak.muted) }
                    ForEach(Array([("today", "Aujourd'hui"), ("week", "Cette semaine")].enumerated()), id: \.offset) { idx, sec in
                        let group = notifs.filter { $0.section == sec.0 }
                        if !group.isEmpty {
                            header(sec.1).padding(.top, idx == 0 ? 0 : 18)
                            ForEach(group) { n in
                                item(NotifItem(icon: notifSymbol(n.icon), green: n.accent == "green", text: n.text, time: n.time_ago, unread: n.unread), route: route(n.icon))
                            }
                        }
                    }
                }.padding(.horizontal, 22).padding(.top, 16)
            }
            BottomNav(current: .accueil)
        }
        .task { await reload() }
    }
    func header(_ t: String) -> some View { Text(t.uppercased()).font(AkFont.bold(12)).foregroundColor(Ak.faint).frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 11) }
    private func item(_ n: NotifItem, route: Route) -> some View {
        HStack(spacing: 12) {
            Image(systemName: n.icon).font(.system(size: 20)).foregroundColor(n.green ? Ak.green : Ak.orange)
                .frame(width: 42, height: 42).background(n.green ? Ak.greenSoft : Ak.orangeSoft).clipShape(RoundedRectangle(cornerRadius: 12))
            VStack(alignment: .leading, spacing: 2) {
                Text(n.text).font(AkFont.semibold(13.5)).foregroundColor(Ak.ink)
                Text(n.time).font(AkFont.regular(11.5)).foregroundColor(Ak.faint)
            }
            Spacer()
            if n.unread { Circle().fill(Ak.orange).frame(width: 8, height: 8) }
        }.akCard(radius: 16).padding(.bottom, 10)
        .contentShape(Rectangle()).onTapGesture { router.go(route) }
    }
}
