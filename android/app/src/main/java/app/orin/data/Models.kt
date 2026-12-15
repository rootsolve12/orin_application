package app.orin.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class SessionTokens(
    @SerialName("access_token") val accessToken: String,
    @SerialName("refresh_token") val refreshToken: String,
    val user: AuthUser,
)

@Serializable
data class AuthUser(val id: String, val email: String? = null)

@Serializable
data class EventSummary(
    val id: String,
    val title: String,
    val summary: String? = null,
    val category: String? = null,
    val mode: String = "in_person",
    val venue: String? = null,
    @SerialName("starts_at") val startsAt: String? = null,
    @SerialName("ends_at") val endsAt: String? = null,
    val status: String = "published",
    @SerialName("team_max") val teamMax: Int = 1,
    @SerialName("about_text") val about: String? = null,
    @SerialName("fee_amount") val feeAmount: Double? = null,
    @SerialName("fee_currency") val feeCurrency: String? = null,
    @SerialName("banner_url") val bannerUrl: String? = null,
    @SerialName("team_min") val teamMin: Int = 1,
    val capacity: Int? = null,
    @SerialName("registration_closes_at") val registrationClosesAt: String? = null,
    @SerialName("theme_tracks") val themeTracks: List<ThemeTrack> = emptyList(),
    val details: EventDetailsJson? = null,
    val gallery: List<GalleryItem> = emptyList(),
    val contacts: List<ContactItem> = emptyList(),
    val rewards: List<RewardItem> = emptyList(),
    @SerialName("about_host") val aboutHost: String? = null,
    val skills: List<String> = emptyList(),
    @SerialName("created_by") val createdBy: String? = null,
    @SerialName("college_id") val collegeId: String? = null,
)

@Serializable
data class ThemeTrack(val title: String, val description: String? = null, @SerialName("image_url") val imageUrl: String? = null)

@Serializable
data class FaqItem(val question: String = "", val answer: String = "")

@Serializable
data class EventDetailsJson(
    val eligibility: String? = null,
    val rules: String? = null,
    val schedule: String? = null,
    val faqs: List<FaqItem> = emptyList(),
)

@Serializable
data class GalleryItem(val url: String, val caption: String? = null)

@Serializable
data class ContactItem(val name: String = "", val role: String? = null, val email: String? = null, val phone: String? = null)

@Serializable
data class RewardItem(val title: String = "", val description: String? = null, val amount: String? = null)

@Serializable
data class EventRef(
    val title: String,
    @SerialName("starts_at") val startsAt: String? = null,
    val venue: String? = null,
)

@Serializable
data class MyRegistration(
    val id: String,
    @SerialName("event_id") val eventId: String,
    val status: String,
    @SerialName("checked_in_at") val checkedInAt: String? = null,
    @SerialName("team_id") val teamId: String? = null,
    @SerialName("created_at") val createdAt: String? = null,
    @SerialName("payment_status") val paymentStatus: String = "not_required",
    val events: EventRef? = null,
)

@Serializable
data class PaymentOrder(
    val key: String,
    @SerialName("order_id") val orderId: String,
    val amount: Long,
    val currency: String = "INR",
    val name: String = "Orin",
    val description: String = "",
)

@Serializable
data class SignUpBody(val email: String, val password: String, val data: SignUpMeta)

@Serializable
data class SignUpMeta(
    @SerialName("full_name") val fullName: String,
    @SerialName("terms_accepted") val termsAccepted: String = "true",
    @SerialName("age_confirmed") val ageConfirmed: String = "true",
)

@Serializable
data class PkceBody(@SerialName("auth_code") val authCode: String, @SerialName("code_verifier") val codeVerifier: String)

@Serializable
data class ProfileGate(
    @SerialName("onboarded_at") val onboardedAt: String? = null,
    @SerialName("full_name") val fullName: String? = null,
    @SerialName("college_id") val collegeId: String? = null,
)

@Serializable
data class CollegeRow(val id: String, val name: String, val city: String? = null)

@Serializable
data class OnboardPatch(
    @SerialName("full_name") val fullName: String,
    @SerialName("college_id") val collegeId: String?,
    @SerialName("onboarded_at") val onboardedAt: String,
    @SerialName("department_id") val departmentId: String? = null,
    @SerialName("year_of_study") val yearOfStudy: String? = null,
)

@Serializable
data class DepartmentRow(val id: String, val name: String)

@Serializable
data class SignInBody(val email: String, val password: String)

@Serializable
data class OtpRequestBody(val email: String, @SerialName("create_user") val createUser: Boolean = false)

@Serializable
data class RecoverBody(val email: String)

@Serializable
data class NewPasswordBody(val password: String)

@Serializable
data class OtpVerifyBody(val email: String, val token: String, val type: String = "email")

@Serializable
data class RefreshBody(@SerialName("refresh_token") val refreshToken: String)

@Serializable
data class RegisterSoloBody(
    @SerialName("p_event") val event: String,
    @SerialName("p_answers") val answers: Map<String, String> = emptyMap(),
)

@Serializable
data class ApiError(val message: String? = null, val error: String? = null, @SerialName("msg") val msg: String? = null, @SerialName("error_description") val description: String? = null) {
    fun text(): String = message ?: error ?: description ?: msg ?: "Something went wrong"
}

@Serializable
data class RegisterTeamBody(
    @SerialName("p_event") val event: String,
    @SerialName("p_team_name") val teamName: String,
    @SerialName("p_answers") val answers: Map<String, String> = emptyMap(),
)

@Serializable
data class JoinTeamBody(
    @SerialName("p_join_code") val joinCode: String,
    @SerialName("p_answers") val answers: Map<String, String> = emptyMap(),
)

@Serializable
data class RoundSummary(
    val id: String,
    val name: String,
    val type: String,
    @SerialName("starts_at") val startsAt: String? = null,
    @SerialName("ends_at") val endsAt: String? = null,
    val instructions: String? = null,
)

@Serializable
data class AppNotification(
    val id: String,
    val title: String,
    val body: String? = null,
    @SerialName("read_at") val readAt: String? = null,
    @SerialName("created_at") val createdAt: String,
    val type: String? = null,
    val link: String? = null,
)

@Serializable
data class ReadPatch(@SerialName("read_at") val readAt: String)

@Serializable
data class SubmissionRow(
    val id: String,
    @SerialName("round_id") val roundId: String,
    val content: String? = null,
    val files: List<SubmittedFile> = emptyList(),
    val links: List<String> = emptyList(),
)

@Serializable
data class SubmittedFile(val name: String, val path: String, val size: Long? = null, val bucket: String? = null)

@Serializable
data class FilesPatch(val files: List<SubmittedFile>)

@Serializable
data class NewSubmissionFiles(
    @SerialName("round_id") val roundId: String,
    @SerialName("registration_id") val registrationId: String,
    val files: List<SubmittedFile>,
)

@Serializable
data class NewSubmission(
    @SerialName("round_id") val roundId: String,
    @SerialName("registration_id") val registrationId: String,
    val content: String,
    val links: List<String> = emptyList(),
)

@Serializable
data class SubmissionPatch(val content: String, val links: List<String> = emptyList())

@Serializable
data class CertificateRow(
    val id: String,
    val kind: String,
    val title: String,
    @SerialName("verification_code") val code: String,
    @SerialName("issued_at") val issuedAt: String,
)

@Serializable
data class RoleRow(val role: String)

@Serializable
data class CheckInBody(@SerialName("p_registration") val registration: String)

@Serializable
data class CheckInResult(
    @SerialName("full_name") val fullName: String? = null,
    @SerialName("team_name") val teamName: String? = null,
    val already: Boolean = false,
)

@Serializable
data class JudgeAssignment(
    @SerialName("event_id") val eventId: String,
    val status: String,
    val events: EventRef? = null,
)

@Serializable
data class RespondInviteBody(@SerialName("p_event") val event: String, @SerialName("p_accept") val accept: Boolean)

@Serializable
data class QueueBody(@SerialName("p_event") val event: String)

@Serializable
data class QueueRow(
    @SerialName("submission_id") val submissionId: String,
    @SerialName("round_id") val roundId: String,
    @SerialName("round_name") val roundName: String,
    val label: String,
    val status: String,
    @SerialName("my_total") val myTotal: Double? = null,
)

@Serializable
data class RubricItem(val name: String, val max: Double)

@Serializable
data class RubricRow(val rubric: List<RubricItem> = emptyList())

@Serializable
data class SubmissionBody(val content: String? = null)

@Serializable
data class EvaluationBody(
    @SerialName("p_submission") val submission: String,
    @SerialName("p_criteria") val criteria: Map<String, Double>,
    @SerialName("p_comment") val comment: String? = null,
)

@Serializable
data class RoleOnly(val role: String)

@Serializable
data class PendingEvent(val id: String, val title: String, val summary: String? = null, @SerialName("starts_at") val startsAt: String? = null)

@Serializable
data class OrgRequest(
    val id: String,
    @SerialName("club_name") val clubName: String,
    val reason: String? = null,
    @SerialName("created_at") val createdAt: String,
)

@Serializable
data class ReviewRequestBody(
    @SerialName("p_request") val request: String,
    @SerialName("p_approve") val approve: Boolean,
)

@Serializable
data class TransitionBody(
    @SerialName("p_event") val event: String,
    @SerialName("p_to") val to: String,
    @SerialName("p_note") val note: String? = null,
)

@Serializable
data class PlatformFlags(val circles: Boolean = true, val careers: Boolean = true)

/** Maintenance mode and feature switches set by a super admin (platform_status). */
@Serializable
data class PlatformStatus(
    val maintenance: Boolean = false,
    @SerialName("maintenance_message") val message: String? = null,
    val flags: PlatformFlags = PlatformFlags(),
)

@Serializable
data class AccountRow(
    val role: String? = null,
    @SerialName("suspended_at") val suspendedAt: String? = null,
    @SerialName("suspended_reason") val suspendedReason: String? = null,
)

@Serializable
data class CircleRow(val id: String, val name: String, val description: String? = null)

@Serializable
data class CircleMemberRow(@SerialName("circle_id") val circleId: String)

@Serializable
data class CirclePostRow(
    val id: String,
    val kind: String,
    val title: String,
    val body: String,
    @SerialName("created_at") val createdAt: String,
    @SerialName("circle_votes") val votes: List<CountRow> = emptyList(),
    @SerialName("circle_replies") val replies: List<CountRow> = emptyList(),
) {
    val voteCount: Int get() = votes.firstOrNull()?.count ?: 0
    val replyCount: Int get() = replies.firstOrNull()?.count ?: 0
}

@Serializable
data class CountRow(val count: Int = 0)

@Serializable
data class VoteRow(@SerialName("post_id") val postId: String)

@Serializable
data class NewVoteBody(@SerialName("post_id") val postId: String)

@Serializable
data class ReplyRow(val id: String, val body: String, @SerialName("created_at") val createdAt: String, val profiles: ReplyAuthor? = null)

@Serializable
data class ReplyAuthor(@SerialName("full_name") val fullName: String = "")

@Serializable
data class NewReplyBody(@SerialName("post_id") val postId: String, val body: String)

@Serializable
data class JoinCircleBody(@SerialName("circle_id") val circleId: String)

@Serializable
data class NewPostBody(@SerialName("circle_id") val circleId: String, val kind: String, val title: String, val body: String)

@Serializable
data class TicketRow(val id: String, val subject: String, val status: String, val category: String)

@Serializable
data class MessageRow(val id: String, val body: String, @SerialName("is_staff") val isStaff: Boolean, @SerialName("created_at") val createdAt: String)

@Serializable
data class NewTicketBody(val subject: String, val category: String)

@Serializable
data class NewMessageBody(@SerialName("ticket_id") val ticketId: String, val body: String)

@Serializable
data class IdOnly(val id: String)

@Serializable
data class QuizAttempt(
    val id: String,
    val deadline: String? = null,
    val answers: Map<String, Int> = emptyMap(),
    @SerialName("submitted_at") val submittedAt: String? = null,
    val score: Double? = null,
    @SerialName("max_score") val maxScore: Double? = null,
)

@Serializable
data class QuizQuestion(val id: String, val position: Int = 0, val prompt: String, val options: List<String>, val marks: Double = 1.0)

@Serializable
data class QuizPayload(val attempt: QuizAttempt, val questions: List<QuizQuestion>)

@Serializable
data class QuizStartBody(@SerialName("p_round") val round: String)

@Serializable
data class QuizSaveBody(
    @SerialName("p_attempt") val attempt: String,
    @SerialName("p_question") val question: String,
    @SerialName("p_choice") val choice: Int?,
)

@Serializable
data class QuizSubmitBody(@SerialName("p_attempt") val attempt: String)

@Serializable
data class AnnouncementRow(val id: String, val title: String, val body: String, @SerialName("created_at") val createdAt: String)

@Serializable
data class TeamTaskRow(val id: String, val title: String, val status: String, val priority: String = "medium")

@Serializable
data class NewTaskBody(@SerialName("team_id") val teamId: String, val title: String)

@Serializable
data class TaskStatusPatch(val status: String)

@Serializable
data class ChannelRow(val id: String, val name: String)

@Serializable
data class TeamMessageRow(val id: String, val body: String, @SerialName("created_at") val createdAt: String, val profiles: ReplyAuthor? = null)

@Serializable
data class NewTeamMessageBody(@SerialName("team_id") val teamId: String, @SerialName("channel_id") val channelId: String, val body: String)

@Serializable
data class MentorRequestRow(
    val id: String,
    val topic: String,
    val message: String,
    val status: String,
    val answer: String? = null,
    @SerialName("answered_at") val answeredAt: String? = null,
    @SerialName("created_at") val createdAt: String? = null,
)

@Serializable
data class NewMentorRequest(
    @SerialName("college_id") val collegeId: String,
    val topic: String,
    val message: String,
)

@Serializable
data class ProfileEditRow(
    @SerialName("full_name") val fullName: String = "",
    val headline: String? = null,
    val bio: String? = null,
    @SerialName("college_id") val collegeId: String? = null,
)

@Serializable
data class ProfileTextPatch(val headline: String, val bio: String)

@Serializable
data class ChangeCollegeBody(@SerialName("p_college") val college: String)

@Serializable
data class EventIdRow(@SerialName("event_id") val eventId: String)

@Serializable
data class WatchBody(@SerialName("user_id") val userId: String, @SerialName("event_id") val eventId: String)

@Serializable
data class TrackViewBody(@SerialName("p_event") val event: String)

@Serializable
data class MutedRow(val muted: List<String> = emptyList())

@Serializable
data class MutedBody(@SerialName("user_id") val userId: String, val muted: List<String>)

@Serializable
data class PortfolioBody(@SerialName("p_user") val user: String)

@Serializable
data class SearchPeopleBody(@SerialName("p_query") val query: String, @SerialName("p_limit") val limit: Int = 30)

@Serializable
data class PortfolioStats(val events: Int = 0, val podiums: Int = 0, val certificates: Int = 0, val skills: Int = 0)

@Serializable
data class PortfolioSettingsRow(val visibility: String = "public", val username: String? = null, val theme: String = "iris")

@Serializable
data class PortfolioEventRow(
    @SerialName("event_id") val eventId: String,
    val title: String,
    val category: String? = null,
    @SerialName("starts_at") val startsAt: String? = null,
    val college: String = "",
    val awards: List<String> = emptyList(),
    val summary: String? = null,
    val link: String? = null,
)

@Serializable
data class PortfolioCert(val title: String, val kind: String = "", @SerialName("event_title") val eventTitle: String = "", val code: String = "")

@Serializable
data class PortfolioAchievement(
    val title: String,
    val kind: String = "other",
    val issuer: String? = null,
    @SerialName("achieved_on") val achievedOn: String? = null,
    val link: String? = null,
)

/** A portfolio as its visitors see it (the public_portfolio function). */
@Serializable
data class PortfolioData(
    @SerialName("user_id") val userId: String,
    @SerialName("full_name") val fullName: String = "",
    val headline: String? = null,
    val bio: String? = null,
    val college: String? = null,
    val city: String? = null,
    val skills: List<String> = emptyList(),
    val settings: PortfolioSettingsRow = PortfolioSettingsRow(),
    val stats: PortfolioStats = PortfolioStats(),
    val events: List<PortfolioEventRow> = emptyList(),
    val certificates: List<PortfolioCert> = emptyList(),
    val achievements: List<PortfolioAchievement> = emptyList(),
)

@Serializable
data class PersonHit(
    val id: String,
    @SerialName("full_name") val fullName: String = "",
    val headline: String? = null,
    val college: String? = null,
    val skills: List<String> = emptyList(),
)

@Serializable
data class AchievementRow(
    val id: String,
    val title: String,
    val kind: String = "other",
    val issuer: String? = null,
    @SerialName("achieved_on") val achievedOn: String? = null,
    val link: String? = null,
    val details: String? = null,
    val status: String = "pending",
    @SerialName("review_note") val reviewNote: String? = null,
)

@Serializable
data class NewAchievement(
    val title: String,
    val kind: String,
    val issuer: String? = null,
    @SerialName("achieved_on") val achievedOn: String? = null,
    val link: String? = null,
    val details: String? = null,
)

// ---- Journey, results, compare and role requests.

@Serializable
data class JourneyEvent(
    val title: String,
    @SerialName("starts_at") val startsAt: String? = null,
    @SerialName("ends_at") val endsAt: String? = null,
    val status: String = "published",
)

@Serializable
data class JourneyReg(
    val id: String,
    @SerialName("event_id") val eventId: String,
    val status: String,
    @SerialName("team_id") val teamId: String? = null,
    @SerialName("checked_in_at") val checkedInAt: String? = null,
    @SerialName("created_at") val createdAt: String? = null,
    @SerialName("payment_status") val paymentStatus: String = "not_required",
    val events: JourneyEvent? = null,
)

@Serializable
data class TeamName(val id: String, val name: String)

@Serializable
data class LeaderboardBody(@SerialName("p_event") val event: String)

@Serializable
data class LeaderRow(
    val rank: Int,
    val entrant: String,
    val label: String,
    val total: Double,
    @SerialName("round_scores") val roundScores: Map<String, Double> = emptyMap(),
    @SerialName("is_mine") val isMine: Boolean = false,
)

@Serializable
data class TrackItem(val title: String)

@Serializable
data class CompareEvent(
    val id: String,
    val title: String,
    val mode: String = "offline",
    val venue: String? = null,
    @SerialName("starts_at") val startsAt: String? = null,
    @SerialName("ends_at") val endsAt: String? = null,
    @SerialName("team_min") val teamMin: Int = 1,
    @SerialName("team_max") val teamMax: Int = 1,
    val capacity: Int? = null,
    val rewards: List<RewardItem> = emptyList(),
    @SerialName("registration_closes_at") val registrationClosesAt: String? = null,
    @SerialName("theme_tracks") val tracks: List<TrackItem> = emptyList(),
)

@Serializable
data class RoleRequestRow(
    val status: String,
    @SerialName("created_at") val createdAt: String,
    @SerialName("review_note") val reviewNote: String? = null,
)

@Serializable
data class NewOrganizerRequest(
    @SerialName("user_id") val userId: String,
    @SerialName("college_id") val collegeId: String,
    @SerialName("club_name") val clubName: String,
    val reason: String? = null,
)

@Serializable
data class NewCollegeAdminRequest(
    @SerialName("user_id") val userId: String,
    @SerialName("college_id") val collegeId: String? = null,
    @SerialName("college_name") val collegeName: String,
    @SerialName("college_city") val collegeCity: String? = null,
    val designation: String,
    @SerialName("proof_url") val proofUrl: String? = null,
)

// ---- Projects.

@Serializable
data class ProjectRow(
    val id: String,
    val name: String,
    val pitch: String? = null,
    val description: String? = null,
    val track: String? = null,
    val skills: List<String> = emptyList(),
    @SerialName("repo_url") val repoUrl: String? = null,
    @SerialName("event_id") val eventId: String? = null,
    @SerialName("team_id") val teamId: String? = null,
)

@Serializable
data class NewProject(
    @SerialName("owner_id") val ownerId: String,
    val name: String,
    val pitch: String? = null,
    val description: String? = null,
    val track: String? = null,
    val skills: List<String> = emptyList(),
    @SerialName("team_id") val teamId: String? = null,
)

@Serializable
data class ProjectPatch(
    val name: String,
    val pitch: String?,
    val description: String?,
    val track: String?,
    val skills: List<String>,
    @SerialName("repo_url") val repoUrl: String?,
)

@Serializable
data class ProjectFileRow(
    val id: String,
    val name: String,
    val path: String,
    @SerialName("size_bytes") val sizeBytes: Long = 0,
    val mime: String? = null,
)

@Serializable
data class NewProjectFile(
    @SerialName("project_id") val projectId: String,
    val name: String,
    val path: String,
    @SerialName("size_bytes") val sizeBytes: Long,
    val mime: String?,
    @SerialName("uploaded_by") val uploadedBy: String,
)

@Serializable
data class ProjectVersionRow(
    val id: String,
    val number: Int,
    val label: String = "",
    @SerialName("created_at") val createdAt: String? = null,
    @SerialName("submitted_round_id") val submittedRoundId: String? = null,
)

@Serializable
data class SaveVersionBody(@SerialName("p_project") val project: String, @SerialName("p_label") val label: String)

@Serializable
data class RestoreVersionBody(@SerialName("p_version") val version: String)

@Serializable
data class SubmitProjectBody(@SerialName("p_project") val project: String, @SerialName("p_round") val round: String)

@Serializable
data class SignedUrlBody(val expiresIn: Int = 120)

@Serializable
data class SignedUrlReply(val signedURL: String)

@Serializable
data class FlagBody(@SerialName("event_id") val eventId: String, @SerialName("reporter_id") val reporterId: String, val reason: String)

@Serializable
data class HostProfile(
    val id: String,
    @SerialName("full_name") val fullName: String? = null,
    val headline: String? = null,
    val bio: String? = null,
    @SerialName("college_id") val collegeId: String? = null,
)

@Serializable
data class CollegeName(val id: String, val name: String)

@Serializable
data class ScoreSheet(val criteria: Map<String, Double> = emptyMap(), val comment: String? = null)

@Serializable
data class EntryContent(val content: String? = null, val links: List<String> = emptyList())

@Serializable
data class DraftBody(
    @SerialName("submission_id") val submissionId: String,
    @SerialName("judge_id") val judgeId: String,
    val criteria: Map<String, Double>,
    val comment: String? = null,
    @SerialName("updated_at") val updatedAt: String,
)

@Serializable
data class ConflictBody(@SerialName("p_submission") val submission: String, @SerialName("p_reason") val reason: String)
