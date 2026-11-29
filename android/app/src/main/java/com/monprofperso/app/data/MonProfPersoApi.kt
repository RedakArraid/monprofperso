package com.monprofperso.app.data

import android.os.Handler
import android.os.Looper
import com.monprofperso.app.BuildConfig
import com.google.gson.Gson
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query
import java.util.concurrent.TimeUnit

/** Configuration de l'URL de base de l'API commune. */
object ApiConfig {
    const val BASE_URL = BuildConfig.API_BASE_URL
}

interface MonProfPersoApi {
    @POST("api/auth/logout")
    suspend fun revokeSession(@Header("Authorization") authorization: String): Response<Unit>

    @GET("api/capabilities")
    suspend fun capabilities(): Map<String, Boolean>

    @GET("api/account/export")
    suspend fun exportAccount(): okhttp3.ResponseBody

    @GET("api/account/deletion-request")
    suspend fun accountDeletion(): AccountDeletionDto

    @POST("api/account/deletion-request")
    suspend fun requestAccountDeletion(@Body body: Map<String, String>): AccountDeletionDto

    @DELETE("api/account/deletion-request")
    suspend fun cancelAccountDeletion(): AccountDeletionDto

    @GET("api/account/preferences")
    suspend fun accountPreferences(): NotificationPreferencesDto

    @retrofit2.http.PUT("api/account/preferences")
    suspend fun updateAccountPreferences(@Body body: Map<String, Boolean>): NotificationPreferencesDto

    @GET("api/me")
    suspend fun me(): UserDto

    @GET("api/subjects")
    suspend fun subjects(): List<SubjectDto>

    @GET("api/levels")
    suspend fun levels(): List<LevelDto>

    @GET("api/programs")
    suspend fun programs(): List<ProgramDto>

    @POST("api/admin/programs")
    suspend fun createProgram(@Body body: Map<String, @JvmSuppressWildcards Any?>): ProgramDto

    @DELETE("api/admin/programs/{slug}")
    suspend fun deleteProgram(@Path("slug") slug: String): Response<Unit>

    // --- Espace admin (rôle admin requis ; le token Bearer est ajouté par l'intercepteur) ---
    @POST("api/admin/subjects")
    suspend fun createSubject(@Body body: Map<String, String>): SubjectDto

    @DELETE("api/admin/subjects/{slug}")
    suspend fun deleteSubject(@Path("slug") slug: String): Response<Unit>

    @POST("api/admin/levels")
    suspend fun createLevel(@Body body: Map<String, @JvmSuppressWildcards Any?>): LevelDto

    @DELETE("api/admin/levels/{slug}")
    suspend fun deleteLevel(@Path("slug") slug: String): Response<Unit>

    @GET("api/resources")
    suspend fun resources(
        @Query("type") type: String? = null,
        @Query("subject") subject: String? = null,
        @Query("level") level: String? = null,
        @Query("program") program: String? = null,
    ): List<ResourceDto>

    @POST("api/admin/resources")
    suspend fun createResource(@Body body: Map<String, @JvmSuppressWildcards Any?>): ResourceDto

    @DELETE("api/admin/resources/{id}")
    suspend fun deleteResource(@Path("id") id: Int): Response<Unit>

    // --- Paramètres plateforme (réseaux sociaux + contact) ---
    @GET("api/settings")
    suspend fun settings(): Map<String, String>

    @retrofit2.http.PUT("api/admin/settings")
    suspend fun updateSettings(@Body body: Map<String, String>): Map<String, String>

    // --- Documents légaux ---
    @GET("api/legal")
    suspend fun legalDocs(): List<LegalDocDto>

    @retrofit2.http.PUT("api/admin/legal/{slug}")
    suspend fun uploadLegalDoc(@Path("slug") slug: String, @Body body: Map<String, @JvmSuppressWildcards Any?>): LegalDocDto

    @GET("api/teachers")
    suspend fun teachers(
        @Query("format") format: String? = null,
        @Query("level") level: String? = null,
    ): List<TeacherDto>

    @GET("api/teachers/{id}")
    suspend fun teacher(@Path("id") id: Int): TeacherDto

    @GET("api/courses")
    suspend fun courses(@Query("status") status: String? = null): List<CourseDto>

    @GET("api/courses/{id}")
    suspend fun courseDetails(@Path("id") id: Int): CourseDetailsDto

    @GET("api/referral")
    suspend fun referral(): ReferralDto

    @POST("api/referral/code")
    suspend fun createReferral(): ReferralDto

    @POST("api/referral/redeem")
    suspend fun redeemReferral(@Body body: Map<String, String>): ReferralDto

    @GET("api/courses/{id}/messages")
    suspend fun courseMessages(@Path("id") id: Int, @Query("before") before: Int? = null): CourseMessagePageDto

    @POST("api/courses/{id}/messages")
    suspend fun sendCourseMessage(@Path("id") id: Int, @Body body: Map<String, String>): CourseMessageDto

    @retrofit2.http.PUT("api/courses/{id}/details")
    suspend fun updateCourseDetails(@Path("id") id: Int, @Body body: Map<String, @JvmSuppressWildcards Any?>): CourseDetailsDto

    @POST("api/courses/{id}/schedule")
    suspend fun proposeSchedule(@Path("id") id: Int, @Body body: Map<String, String>): CourseDetailsDto

    @POST("api/courses/{id}/schedule/{proposalId}/respond")
    suspend fun respondSchedule(@Path("id") id: Int, @Path("proposalId") proposalId: Int, @Body body: Map<String, String>): CourseDetailsDto

    @POST("api/courses/{id}/cancel")
    suspend fun cancelCourse(@Path("id") id: Int, @Body body: Map<String, String>): CourseDetailsDto

    @POST("api/courses/{id}/report")
    suspend fun reportCourse(@Path("id") id: Int, @Body body: Map<String, String>): CourseDetailsDto

    @POST("api/courses/{id}/review")
    suspend fun reviewCourse(@Path("id") id: Int, @Body body: Map<String, @JvmSuppressWildcards Any?>): okhttp3.ResponseBody

    @POST("api/courses/{id}/refund-requests")
    suspend fun requestRefund(@Path("id") id: Int, @Body body: Map<String, @JvmSuppressWildcards Any?>): okhttp3.ResponseBody

    @POST("api/teacher/payout-requests")
    suspend fun requestPayout(@Body body: Map<String, @JvmSuppressWildcards Any?>): okhttp3.ResponseBody

    @POST("api/bookings")
    suspend fun book(@Body body: Map<String, @JvmSuppressWildcards Any?>): BookingResponse

    @POST("api/payments/charge-mobile")
    suspend fun chargeMobile(@Body body: Map<String, @JvmSuppressWildcards Any?>): ChargeMobileResponse

    @POST("api/payments/submit-otp")
    suspend fun submitPaymentOtp(@Body body: Map<String, @JvmSuppressWildcards Any?>): ChargeMobileResponse

    @GET("api/payments/{id}/status")
    suspend fun paymentStatus(@Path("id") id: Int): PaymentStatusResponse

    @GET("api/notifications")
    suspend fun notifications(): List<NotificationDto>

    @GET("api/notifications/unread")
    suspend fun unreadCount(): UnreadDto

    @POST("api/notifications/read")
    suspend fun markNotificationsRead(): Response<Unit>

    @GET("api/progress")
    suspend fun progress(): ProgressDto

    @GET("api/groups")
    suspend fun groups(): List<GroupDto>

    @GET("api/groups/{id}")
    suspend fun group(@Path("id") id: Int): GroupDto

    @GET("api/commerce/orders")
    suspend fun commerceOrders(): List<CommerceOrderDto>

    @POST("api/commerce/orders")
    suspend fun joinGroup(@Body body: Map<String, @JvmSuppressWildcards Any>): CommerceOrderDto

    @GET("api/subscription/mine")
    suspend fun subscriptionStatus(): SubscriptionStatusDto

    @GET("api/subscription/plans")
    suspend fun plans(): List<PlanDto>

    // --- Espace professeur ---
    @GET("api/teacher/dashboard")
    suspend fun teacherDashboard(): TeacherDashboardDto

    @GET("api/teacher/requests")
    suspend fun teacherRequests(): List<TeacherRequestDto>

    @GET("api/teacher/earnings")
    suspend fun teacherEarnings(): TeacherEarningsDto

    @GET("api/teacher/profile")
    suspend fun teacherProfile(): TeacherProfileDto

    @retrofit2.http.PUT("api/teacher/profile")
    suspend fun updateTeacherProfile(@Body body: Map<String, @JvmSuppressWildcards Any?>): TeacherProfileDto

    @POST("api/teacher/requests/{id}/accept")
    suspend fun acceptRequest(@Path("id") id: Int): Response<Unit>

    @POST("api/teacher/opportunities/{id}/accept")
    suspend fun acceptOpportunity(@Path("id") id: Int): Response<Unit>

    @POST("api/teacher/requests/{id}/refuse")
    suspend fun refuseRequest(@Path("id") id: Int): Response<Unit>

    // --- Besoins parents (parcours sans négociation) ---
    @GET("api/children")
    suspend fun children(): List<ChildDto>

    @POST("api/children")
    suspend fun createChild(@Body body: Map<String, @JvmSuppressWildcards Any?>): ChildDto

    @GET("api/needs")
    suspend fun needs(): List<NeedDto>

    @POST("api/needs")
    suspend fun createNeed(@Body body: Map<String, @JvmSuppressWildcards Any?>): NeedDto

    @POST("api/needs/{id}/accept-price")
    suspend fun acceptNeedPrice(@Path("id") id: Int): NeedDto

    @POST("api/needs/{id}/cancel")
    suspend fun cancelNeed(@Path("id") id: Int): okhttp3.ResponseBody

    @POST("api/auth/login")
    suspend fun login(@Body body: Map<String, String>): AuthResponse

    @POST("api/auth/signup")
    suspend fun signup(@Body body: Map<String, String>): AuthResponse

    @GET("api/auth/otp-channels")
    suspend fun otpChannels(): OtpChannelsDto

    @GET("api/account/consent")
    suspend fun accountConsent(): AccountConsentDto

    @POST("api/account/consent")
    suspend fun acceptAccountConsent(@Body body: Map<String, @JvmSuppressWildcards Any>): okhttp3.ResponseBody

    @POST("api/auth/request-otp")
    suspend fun requestOtp(@Body body: Map<String, String>): RequestOtpResponse

    @POST("api/auth/verify-otp")
    suspend fun verifyOtp(@Body body: Map<String, String>): VerifyResponse

    @GET("api/admin/otp-settings")
    suspend fun otpSettings(): Map<String, String>

    @retrofit2.http.PUT("api/admin/otp-settings")
    suspend fun updateOtpSettings(@Body body: Map<String, String>): Map<String, String>

    @POST("api/teacher-applications")
    suspend fun submitTeacherApplication(@Body body: Map<String, @JvmSuppressWildcards Any?>): TeacherApplicationResultDto

    @GET("api/teacher-applications/status")
    suspend fun teacherApplicationStatus(@Query("phone") phone: String): TeacherApplicationStatusDto
}

object Api {
    val service: MonProfPersoApi by lazy {
        val logging = HttpLoggingInterceptor().apply {
            level = if (BuildConfig.DEBUG) HttpLoggingInterceptor.Level.BASIC else HttpLoggingInterceptor.Level.NONE
        }
        val auth = okhttp3.Interceptor { chain ->
            val token = TokenStore.token
            val req = if (token != null && chain.request().header("Authorization") == null)
                chain.request().newBuilder().addHeader("Authorization", "Bearer $token").build()
            else chain.request()
            val response = chain.proceed(req)
            if (token != null && !req.url.encodedPath.startsWith("/api/auth/")) {
                val reauth = response.code == 403 && runCatching {
                    Gson().fromJson(response.peekBody(4096).string(), ApiFailureDto::class.java)?.error == "reauthentication_required"
                }.getOrDefault(false)
                if (response.code == 401 || reauth) Handler(Looper.getMainLooper()).post {
                    if (TokenStore.token == token) Auth.requireLogin()
                }
            }
            response
        }
        val client = OkHttpClient.Builder()
            .addInterceptor(auth)
            .addInterceptor(logging)
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(35, TimeUnit.SECONDS)
            .build()
        Retrofit.Builder()
            .baseUrl(ApiConfig.BASE_URL)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(MonProfPersoApi::class.java)
    }
}
