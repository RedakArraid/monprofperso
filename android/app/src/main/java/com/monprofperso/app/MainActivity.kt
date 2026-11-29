package com.monprofperso.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.monprofperso.app.data.TokenStore
import com.monprofperso.app.nav.MonProfPersoNavGraph
import com.monprofperso.app.ui.theme.MonProfPersoTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        TokenStore.init(applicationContext)
        com.monprofperso.app.data.AppState.authRole = TokenStore.role
        setContent {
            MonProfPersoTheme {
                MonProfPersoNavGraph()
            }
        }
    }
}
