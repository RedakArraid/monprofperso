package com.monprofperso.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import com.monprofperso.app.data.Api
import com.monprofperso.app.data.NotificationDto
import kotlinx.coroutines.launch
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.monprofperso.app.nav.NavActions
import com.monprofperso.app.nav.Routes
import com.monprofperso.app.ui.components.*
import com.monprofperso.app.ui.theme.AkColors
import com.monprofperso.app.ui.theme.Hanken
import com.monprofperso.app.ui.theme.Schibsted

private data class Notif(val icon: ImageVector, val green: Boolean, val text: String, val time: String, val unread: Boolean)

private fun notifIcon(key: String): ImageVector = when (key) {
    "chat" -> Icons.Filled.ChatBubble
    "wallet" -> Icons.Filled.AccountBalanceWallet
    "seal" -> Icons.Filled.Verified
    "gift" -> Icons.Filled.CardGiftcard
    else -> Icons.Filled.EventAvailable
}

private fun notifRoute(key: String): String = when (key) {
    "chat" -> Routes.Messaging
    "wallet" -> Routes.Wallet
    "gift" -> Routes.Referral
    else -> Routes.MyCourses
}

@Composable
fun NotificationsScreen(nav: NavActions) {
    val scope = rememberCoroutineScope()
    var notifs by remember { mutableStateOf<List<NotificationDto>?>(null) }
    var offline by remember { mutableStateOf(false) }
    suspend fun reload() {
        runCatching { Api.service.notifications() }
            .onSuccess {
                notifs = it
                offline = false
            }
            .onFailure { offline = true }
    }
    LaunchedEffect(Unit) { reload() }
    val items = notifs ?: emptyList()

    AkScreen(applyBottomInset = false) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 22.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Notifications", fontFamily = Schibsted, fontWeight = FontWeight.ExtraBold, fontSize = 23.sp, color = AkColors.Ink, modifier = Modifier.weight(1f))
            if (!offline && items.any { it.unread }) {
                Text("Tout lire", fontFamily = Hanken, fontWeight = FontWeight.Bold, fontSize = 12.5.sp, color = AkColors.Green,
                    modifier = Modifier.clickable {
                        scope.launch {
                            runCatching { Api.service.markNotificationsRead() }
                                .onSuccess { reload() }
                                .onFailure { offline = true }
                        }
                    })
            }
        }
        Column(Modifier.weight(1f).verticalScrollSafe().padding(horizontal = 22.dp).padding(top = 16.dp)) {
            if (offline) {
                OfflineBanner(onRetry = { scope.launch { reload() } })
            } else if (notifs == null) {
                LoadingRow()
            } else if (items.isEmpty()) {
                Text("Aucune notification.", fontFamily = Hanken, fontSize = 13.sp, color = AkColors.Faint)
            }
            listOf("today" to "Aujourd'hui", "week" to "Cette semaine").forEach { (section, title) ->
                val group = items.filter { it.section == section }
                if (group.isNotEmpty()) {
                    NotifHeader(title)
                    group.forEach { n ->
                        NotifItem(Notif(notifIcon(n.icon), n.accent == "green", n.text, n.timeAgo, n.unread)) { nav.go(notifRoute(n.icon)) }
                    }
                    Spacer(Modifier.height(18.dp))
                }
            }
            Spacer(Modifier.height(16.dp))
        }
        BottomNav(NavTab.Accueil, nav::selectTab)
    }
}

@Composable
private fun NotifHeader(text: String) {
    Text(text.uppercase(), fontFamily = Hanken, fontWeight = FontWeight.Bold, fontSize = 12.sp, color = AkColors.Faint, modifier = Modifier.padding(bottom = 11.dp))
}

@Composable
private fun NotifItem(n: Notif, onClick: () -> Unit = {}) {
    Row(Modifier.fillMaxWidth().padding(bottom = 10.dp).clip(RoundedCornerShape(16.dp)).background(AkColors.White).border(1.dp, AkColors.Border, RoundedCornerShape(16.dp)).clickable { onClick() }.padding(13.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(42.dp).clip(RoundedCornerShape(12.dp)).background(if (n.green) AkColors.GreenSoft else AkColors.OrangeSoft), contentAlignment = Alignment.Center) {
            Icon(n.icon, null, tint = if (n.green) AkColors.Green else AkColors.Orange, modifier = Modifier.size(21.dp))
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(n.text, fontFamily = Hanken, fontWeight = FontWeight.SemiBold, fontSize = 13.5.sp, lineHeight = 18.sp, color = AkColors.Ink)
            Text(n.time, fontFamily = Hanken, fontSize = 11.5.sp, color = AkColors.Faint, modifier = Modifier.padding(top = 2.dp))
        }
        if (n.unread) Box(Modifier.size(8.dp).clip(CircleShape).background(AkColors.Orange))
    }
}
