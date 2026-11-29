package com.monprofperso.app.nav

import androidx.navigation.NavHostController
import com.monprofperso.app.data.AppState
import com.monprofperso.app.data.TokenStore
import com.monprofperso.app.ui.components.NavTab
import com.monprofperso.app.ui.components.TeacherTab

/**
 * Encapsule les actions de navigation pour garder les écrans découplés du NavController.
 */
class NavActions(private val nav: NavHostController) {
    fun back() {
        if (!nav.popBackStack()) {
            go(when {
                TokenStore.token.isNullOrBlank() -> Routes.Welcome
                AppState.authRole == "teacher" -> Routes.TeacherDashboard
                else -> Routes.Home
            })
        }
    }

    fun go(route: String) {
        nav.navigate(route) {
            launchSingleTop = true
            if (route in listOf(Routes.Welcome, Routes.Login) && TokenStore.token.isNullOrBlank()) {
                popUpTo(nav.graph.id) { inclusive = true }
            }
        }
    }

    fun openTeacher(id: Int) {
        AppState.selectedTeacherId = id
        go(Routes.TeacherProfile)
    }

    /** Ouvre un PDF dans le visualiseur in-app (mémorise la cible puis navigue). */
    fun openPdf(url: String, title: String) {
        AppState.pdfUrl = url
        AppState.pdfTitle = title
        go(Routes.PdfViewer)
    }

    /**
     * Entrée dans l'app après authentification : un professeur arrive sur
     * l'espace prof, un parent/élève sur l'accueil. Vide la pile d'auth.
     */
    fun enterApp() {
        if (TokenStore.token.isNullOrBlank()) {
            go(Routes.Login)
            return
        }
        val dest = when {
            AppState.authRole != "teacher" -> Routes.Home
            AppState.authTeacherId != null -> Routes.TeacherDashboard
            else -> Routes.BecomeTeacher
        }
        nav.navigate(dest) {
            popUpTo(nav.graph.id) { inclusive = true }
            launchSingleTop = true
        }
    }

    /** Routage des onglets de la barre inférieure. */
    fun selectTab(tab: NavTab) {
        val route = when (tab) {
            NavTab.Accueil -> Routes.Home
            NavTab.Recherche -> Routes.SearchResults
            NavTab.Cours -> Routes.MyCourses
            NavTab.Progres -> Routes.Progress
            NavTab.Profil -> Routes.Account
        }
        nav.navigate(route) {
            launchSingleTop = true
            restoreState = true
            popUpTo(Routes.Home)
        }
    }

    /** Routage des onglets de l'espace professeur. */
    fun selectTeacherTab(tab: TeacherTab) {
        val route = when (tab) {
            TeacherTab.Tableau -> Routes.TeacherDashboard
            TeacherTab.Demandes -> Routes.CourseRequests
            TeacherTab.Agenda -> Routes.Agenda
            TeacherTab.Revenus -> Routes.Earnings
            TeacherTab.Profil -> Routes.Account
        }
        nav.navigate(route) {
            launchSingleTop = true
            restoreState = true
            popUpTo(Routes.TeacherDashboard)
        }
    }
}
