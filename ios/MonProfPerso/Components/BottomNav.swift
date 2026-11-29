import SwiftUI

struct BottomNav: View {
    let current: ParentTab
    @EnvironmentObject var router: Router

    private func item(_ tab: ParentTab) -> (String, String) {
        switch tab {
        case .accueil:   return ("house.fill", "Accueil")
        case .recherche: return ("magnifyingglass", "Recherche")
        case .cours:     return ("calendar", "Cours")
        case .progres:   return ("chart.line.uptrend.xyaxis", "Progrès")
        case .profil:    return ("person", "Profil")
        }
    }

    var body: some View {
        HStack {
            ForEach(ParentTab.allCases.filter { $0 != .progres || router.featureEnabled("progress") }, id: \.self) { tab in
                let (icon, label) = item(tab)
                let active = tab == current
                NavigationTabButton(icon: icon, label: label, selected: active) { router.selectTab(tab) }
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 5)
        .layoutPriority(1)
        .background { Color.white.ignoresSafeArea(edges: .bottom) }
    }
}

struct TeacherBottomNav: View {
    let current: TeacherTab
    @EnvironmentObject var router: Router

    private func item(_ tab: TeacherTab) -> (String, String) {
        switch tab {
        case .tableau:  return ("square.grid.2x2.fill", "Tableau")
        case .demandes: return ("tray.fill", "Demandes")
        case .agenda:   return ("calendar", "Agenda")
        case .revenus:  return ("creditcard.fill", "Revenus")
        case .profil:   return ("person", "Profil")
        }
    }

    var body: some View {
        HStack {
            ForEach(TeacherTab.allCases, id: \.self) { tab in
                let (icon, label) = item(tab)
                let active = tab == current
                NavigationTabButton(icon: icon, label: label, selected: active) { router.selectTeacherTab(tab) }
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 5)
        .layoutPriority(1)
        .background { Color.white.ignoresSafeArea(edges: .bottom) }
    }
}


private struct NavigationTabButton: View {
    let icon: String
    let label: String
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: 4) {
                Image(systemName: icon).font(.system(size: 21)).accessibilityHidden(true)
                Text(label).font(selected ? AkFont.bold(10) : AkFont.semibold(10)).lineLimit(1)
            }
            .foregroundColor(selected ? Ak.green : Ak.faint)
            .frame(maxWidth: .infinity, minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}
