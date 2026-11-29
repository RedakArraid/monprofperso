# Akwaba, keep rules par défaut Compose
-keepclassmembers class * {
    @androidx.compose.runtime.Composable <methods>;
}

# Les modèles Gson utilisent les noms de champs Kotlin sans @SerializedName.
-keep class com.monprofperso.app.data.**Dto { *; }
-keep class com.monprofperso.app.data.**Response { *; }
-keepattributes Signature,InnerClasses,EnclosingMethod,RuntimeVisibleAnnotations,AnnotationDefault
