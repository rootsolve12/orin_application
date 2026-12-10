package com.orin.mobile

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class DemoRegistration(
    val eventId: String,
    val uid: String,
    val participantName: String,
    val institution: String,
    val status: String,
    val scoreText: String = "",
)

data class DemoCredential(
    val id: String,
    val eventTitle: String,
    val issuedTo: String,
    val verified: Boolean = true,
)

data class DemoChatMessage(
    val id: String,
    val senderName: String,
    val text: String,
    val own: Boolean,
)

data class DemoEvaluationAssignment(
    val id: String,
    val eventId: String,
    val eventTitle: String,
    val projectName: String,
    val teamName: String,
    val status: String = "Assigned",
    val scores: List<Int> = listOf(7, 7, 7, 7, 7, 7),
    val feedback: String = "",
    val shortlisted: Boolean = false,
    val deliverableUrl: String = "https://github.com/orin-demo/campus-copilot",
) {
    val totalScore: Int get() = scores.sum()
}

data class DemoState(
    val activeRole: String? = null,
    val studentName: String = "Aarav Sharma",
    val studentInstitution: String = "IIT Madras",
    val studentDepartment: String = "Computer Science",
    val organizerName: String = "Maya Krishnan",
    val organizerInstitution: String = "IIT Madras",
    val evaluatorName: String = "Prof. Karthik Nair",
    val evaluatorInstitution: String = "IIT Madras",
    val events: List<Event> = defaultDemoEvents(),
    val registrations: List<DemoRegistration> = defaultDemoRegistrations(),
    val savedEventIds: Set<String> = setOf("evt-design-assembly"),
    val credentials: List<DemoCredential> = listOf(
        DemoCredential("ORIN-CERT-2026-041", "Campus Algo Sprint 2026 · Finalist", "Aarav Sharma"),
    ),
    val notifications: List<String> = listOf(
        "Futurecraft AI Hackathon 2027: Prototype Submission round is now open.",
        "Team Pixel Labs shared an updated architecture PDF.",
        "Registration approved for Futurecraft AI Hackathon 2027.",
    ),
    val announcementsByEvent: Map<String, List<String>> = mapOf(
        "evt-futurecraft" to listOf(
            "Prototype round closes Sunday at 11:59 PM IST. Ensure your GitHub repo is public or PDF pitch is attached.",
        ),
    ),
    val teamName: String? = "Pixel Labs",
    val teamCode: String = "PIX204",
    val teamMessages: List<DemoChatMessage> = listOf(
        DemoChatMessage("m1", "Diya Nair", "Uploaded the deck outline to our shared workspace!", false),
        DemoChatMessage("m2", "Aarav Sharma", "Awesome — polishing the Android offline demo flow now.", true),
    ),
    val draftProjectUrls: Map<String, String> = mapOf("evt-futurecraft" to "https://github.com/orin-labs/futurecraft-demo"),
    val lockedSubmissions: Set<String> = emptySet(),
    val evaluationAssignments: List<DemoEvaluationAssignment> = defaultDemoEvaluations(),
    val resultsPublishedEvents: Set<String> = emptySet(),
)

private fun defaultDemoEvents(): List<Event> = listOf(
    Event(
        id = "evt-futurecraft",
        title = "Futurecraft AI Hackathon 2027",
        description = "Flagship 48-hour AI & campus innovation challenge. Build production prototypes evaluated by industry engineers and faculty mentors.",
        status = "Published",
        category = "Hackathons",
        mode = "Hybrid",
        location = "IITM Research Park, Chennai",
        date = "2027-01-24",
        registrationDeadline = "2027-01-17",
        isTeamEvent = true,
        maxCapacity = 150,
        registeredCount = 42,
        currentRoundIndex = 1,
        rounds = listOf(
            EventRound("Ideation & Team Match", "Quiz / Pitch", submissionRequired = false, deadline = "2027-01-19"),
            EventRound("Prototype Submission", "Submission", submissionRequired = true, deadline = "2027-01-24"),
            EventRound("Grand Finale Demo", "Pitch", submissionRequired = false, deadline = "2027-01-26"),
        ),
        tags = listOf("AI", "Kotlin", "React"),
        phase = "Submission",
    ),
    Event(
        id = "evt-design-assembly",
        title = "Design Systems & Mobile UI Workshop",
        description = "Hands-on Material 3 and token-driven interface bootcamp for student product designers and mobile engineers.",
        status = "Published",
        category = "Workshops",
        mode = "In-Person",
        location = "ICSR Hall 2, Chennai",
        date = "2027-02-04",
        registrationDeadline = "2027-02-01",
        isTeamEvent = false,
        maxCapacity = 80,
        registeredCount = 61,
        currentRoundIndex = 0,
        rounds = listOf(
            EventRound("Hands-on Studio", "Workshop", submissionRequired = false, deadline = "2027-02-04"),
        ),
        tags = listOf("UI/UX", "Compose", "Figma"),
        phase = "Hands-on Studio",
    ),
    Event(
        id = "evt-algo-sprint",
        title = "Campus Algo Sprint 2027",
        description = "Fast-paced algorithmic problem-solving contest across campus cohorts with real-time leaderboard rankings.",
        status = "Active",
        category = "Competitions",
        mode = "Online",
        location = "Remote / Live Judge",
        date = "2027-02-12",
        registrationDeadline = "2027-02-10",
        isTeamEvent = false,
        maxCapacity = 300,
        registeredCount = 194,
        currentRoundIndex = 0,
        rounds = listOf(
            EventRound("Qualifier Round", "Coding", submissionRequired = false, deadline = "2027-02-12"),
            EventRound("Finals", "Submission", submissionRequired = true, deadline = "2027-02-15"),
        ),
        tags = listOf("Algorithms", "C++", "Python"),
        phase = "Qualifier Round",
    ),
)

private fun defaultDemoRegistrations(): List<DemoRegistration> = listOf(
    DemoRegistration(
        eventId = "evt-futurecraft",
        uid = "demo-student-1",
        participantName = "Aarav Sharma",
        institution = "IIT Madras",
        status = "Approved",
        scoreText = "Shortlisted · Round 2 Active",
    ),
    DemoRegistration(
        eventId = "evt-futurecraft",
        uid = "demo-student-2",
        participantName = "Diya Nair",
        institution = "IIT Madras",
        status = "Pending",
    ),
    DemoRegistration(
        eventId = "evt-algo-sprint",
        uid = "demo-student-3",
        participantName = "Rohan Menon",
        institution = "Anna University",
        status = "Waitlisted",
    ),
)

private fun defaultDemoEvaluations(): List<DemoEvaluationAssignment> = listOf(
    DemoEvaluationAssignment(
        id = "assign-1",
        eventId = "evt-futurecraft",
        eventTitle = "Futurecraft AI Hackathon 2027",
        projectName = "Smart Campus Copilot",
        teamName = "Pixel Labs",
        deliverableUrl = "https://github.com/orin-demo/campus-copilot",
    ),
    DemoEvaluationAssignment(
        id = "assign-2",
        eventId = "evt-futurecraft",
        eventTitle = "Futurecraft AI Hackathon 2027",
        projectName = "Green Transit Route Planner",
        teamName = "EcoLoop Collective",
        deliverableUrl = "https://github.com/orin-demo/green-transit",
    ),
)

object AndroidDemoStore {
    private val _state = MutableStateFlow(DemoState())
    val state: StateFlow<DemoState> = _state.asStateFlow()

    fun start(role: String) {
        _state.update { it.copy(activeRole = role) }
    }

    fun exit() {
        _state.update { it.copy(activeRole = null) }
    }

    fun toggleBookmark(eventId: String) {
        _state.update { current ->
            val next = if (eventId in current.savedEventIds) current.savedEventIds - eventId else current.savedEventIds + eventId
            current.copy(savedEventIds = next)
        }
    }

    fun registerStudent(eventId: String, name: String, institution: String) {
        _state.update { current ->
            if (current.registrations.any { it.eventId == eventId && it.uid == "demo-student-1" }) {
                return@update current
            }
            val title = current.events.find { it.id == eventId }?.title ?: "ORIN Event"
            current.copy(
                registrations = current.registrations + DemoRegistration(
                    eventId = eventId,
                    uid = "demo-student-1",
                    participantName = name.ifBlank { current.studentName },
                    institution = institution.ifBlank { current.studentInstitution },
                    status = "Pending",
                ),
                events = current.events.map { ev ->
                    if (ev.id == eventId) ev.copy(registeredCount = ev.registeredCount + 1) else ev
                },
                notifications = listOf("Registration submitted for $title.") + current.notifications,
            )
        }
    }

    fun cancelRegistration(eventId: String) {
        _state.update { current ->
            current.copy(
                registrations = current.registrations.filterNot { it.eventId == eventId && it.uid == "demo-student-1" },
                notifications = listOf("Registration cancelled for event $eventId.") + current.notifications,
            )
        }
    }

    fun updateRegistrationDecision(eventId: String, uid: String, nextStatus: String) {
        _state.update { current ->
            current.copy(
                registrations = current.registrations.map { reg ->
                    if (reg.eventId == eventId && reg.uid == uid) reg.copy(status = nextStatus) else reg
                },
                notifications = listOf("Organizer updated status to $nextStatus.") + current.notifications,
            )
        }
    }

    fun publishAnnouncement(eventId: String, text: String) {
        _state.update { current ->
            val existing = current.announcementsByEvent[eventId].orEmpty()
            val title = current.events.find { it.id == eventId }?.title ?: "Event"
            current.copy(
                announcementsByEvent = current.announcementsByEvent + (eventId to (listOf(text) + existing)),
                notifications = listOf("$title announcement: $text") + current.notifications,
            )
        }
    }

    fun saveSubmission(eventId: String, url: String, lock: Boolean) {
        _state.update { current ->
            current.copy(
                draftProjectUrls = current.draftProjectUrls + (eventId to url),
                lockedSubmissions = if (lock) current.lockedSubmissions + eventId else current.lockedSubmissions,
                notifications = listOf(if (lock) "Project locked for evaluation." else "Project draft saved.") + current.notifications,
            )
        }
    }

    fun submitEvaluation(assignmentId: String, scores: List<Int>, feedback: String, shortlisted: Boolean) {
        _state.update { current ->
            val status = if (shortlisted) "Shortlisted" else "Evaluated"
            val target = current.evaluationAssignments.find { it.id == assignmentId }
            current.copy(
                evaluationAssignments = current.evaluationAssignments.map { a ->
                    if (a.id == assignmentId) {
                        a.copy(status = status, scores = scores, feedback = feedback, shortlisted = shortlisted)
                    } else a
                },
                notifications = listOf("Evaluation ($status · ${scores.sum()}/60) recorded for ${target?.projectName ?: "project"}.") + current.notifications,
            )
        }
    }

    fun reportEvaluationConflict(assignmentId: String) {
        _state.update { current ->
            current.copy(
                evaluationAssignments = current.evaluationAssignments.map { a ->
                    if (a.id == assignmentId) a.copy(status = "Conflict Reported") else a
                },
                notifications = listOf("Conflict of interest flagged on evaluation $assignmentId.") + current.notifications,
            )
        }
    }

    fun publishDemoResults(eventId: String) {
        _state.update { current ->
            val ev = current.events.find { it.id == eventId }
            val topScore = current.evaluationAssignments.filter { it.eventId == eventId }.maxOfOrNull { it.totalScore } ?: 45
            current.copy(
                resultsPublishedEvents = current.resultsPublishedEvents + eventId,
                events = current.events.map { e -> if (e.id == eventId) e.copy(status = "Completed") else e },
                registrations = current.registrations.map { r ->
                    if (r.eventId == eventId && r.status == "Approved") r.copy(scoreText = "Published Result · $topScore/60 pts") else r
                },
                notifications = listOf("Official results published for ${ev?.title ?: eventId}.") + current.notifications,
            )
        }
    }

    fun issueDemoCredentials(eventId: String): Int {
        var addedCount = 0
        _state.update { current ->
            val ev = current.events.find { it.id == eventId } ?: return@update current
            val approved = current.registrations.filter { it.eventId == eventId && it.status == "Approved" }
            val newCreds = approved.mapNotNull { reg ->
                val credId = "ORIN-${eventId.takeLast(6).uppercase()}-${reg.uid.takeLast(4).uppercase()}"
                if (current.credentials.any { it.id == credId }) null
                else {
                    addedCount++
                    DemoCredential(id = credId, eventTitle = ev.title, issuedTo = reg.participantName, verified = true)
                }
            }
            current.copy(
                credentials = newCreds + current.credentials,
                notifications = listOf("Issued $addedCount verified credential(s) for ${ev.title}.") + current.notifications,
            )
        }
        return addedCount
    }

    fun sendTeamMessage(text: String) {
        _state.update { current ->
            val sender = when (current.activeRole) {
                "organizer" -> current.organizerName
                "evaluator" -> current.evaluatorName
                else -> current.studentName
            }
            current.copy(
                teamMessages = current.teamMessages + DemoChatMessage(
                    id = "m-${System.currentTimeMillis()}",
                    senderName = sender,
                    text = text,
                    own = true,
                ),
            )
        }
    }

    fun createOrJoinTeam(name: String, code: String = "ORIN27") {
        _state.update { it.copy(teamName = name, teamCode = code) }
    }

    fun leaveTeam() {
        _state.update { it.copy(teamName = null) }
    }

    fun reset() {
        _state.value = DemoState(activeRole = _state.value.activeRole)
    }
}
