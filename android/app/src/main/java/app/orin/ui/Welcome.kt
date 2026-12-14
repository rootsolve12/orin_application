package app.orin.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

private val Ink = Color(0xFF14102E)
private val Violet = Color(0xFF7A5AF0)
private val Amber = Color(0xFFF2B33D)

private class Page(val headline: String, val body: String)

private val pages = listOf(
    Page("Find the event.", "Hackathons, workshops and fests from colleges, in one feed."),
    Page("Run every round.", "Submit entries, take quizzes and always see what is due next."),
    Page("Keep the proof.", "Certificates carry a code that anyone can check online."),
)

/** Three opening screens shown once, before sign in. Loud on purpose: this is the student side. */
@Composable
fun WelcomeScreen(onDone: () -> Unit) {
    val state = rememberPagerState(pageCount = { pages.size })
    val scope = rememberCoroutineScope()
    val last = state.currentPage == pages.lastIndex
    Box(
        Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xFFFF9A76), Color(0xFF7A5AF0), Color(0xFFFFB86B)))),
    ) {
        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().padding(24.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("orin", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                if (!last) TextButton(onClick = onDone) { Text("Skip", color = Color.White.copy(alpha = 0.8f)) }
            }
            HorizontalPager(state, Modifier.weight(1f).fillMaxWidth()) { i ->
                Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.Center) {
                    Box(Modifier.fillMaxWidth().height(260.dp), contentAlignment = Alignment.Center) {
                        when (i) {
                            0 -> PosterStack()
                            1 -> RoundSteps()
                            else -> CertificateCard()
                        }
                    }
                    Spacer(Modifier.height(32.dp))
                    Text(pages[i].headline, color = Color.White, fontSize = 40.sp, lineHeight = 44.sp, fontWeight = FontWeight.ExtraBold)
                    Text(pages[i].body, color = Color.White.copy(alpha = 0.78f), fontSize = 17.sp, lineHeight = 24.sp, modifier = Modifier.padding(top = 12.dp))
                }
            }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    repeat(pages.size) { i ->
                        val on = i == state.currentPage
                        val w = animateDpAsState(if (on) 24.dp else 8.dp, spring(stiffness = 500f), label = "dot")
                        val c = animateColorAsState(if (on) Amber else Color.White.copy(alpha = 0.35f), label = "dotColor")
                        Box(Modifier.height(8.dp).size(width = w.value, height = 8.dp).background(c.value, CircleShape))
                    }
                }
                Button(
                    onClick = { if (last) onDone() else scope.launch { state.animateScrollToPage(state.currentPage + 1) } },
                    colors = ButtonDefaults.buttonColors(containerColor = Amber, contentColor = Ink),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.height(52.dp),
                ) { Text(if (last) "Get started" else "Next", fontWeight = FontWeight.Bold, fontSize = 16.sp) }
            }
        }
    }
}

@Composable
private fun PosterStack() {
    // Sample cards, not real events.
    Box(contentAlignment = Alignment.Center) {
        PosterCard(Color(0xFF8F7BFF), "Workshop", Modifier.rotate(-9f).offset(x = (-36).dp, y = 10.dp))
        PosterCard(Color(0xFF12A594), "Fest", Modifier.rotate(7f).offset(x = 36.dp, y = 4.dp))
        PosterCard(Color.White, "Hackathon", Modifier.rotate(-1f), dark = true)
    }
}

@Composable
private fun PosterCard(color: Color, label: String, modifier: Modifier, dark: Boolean = false) {
    Box(modifier.size(width = 168.dp, height = 220.dp).background(color, RoundedCornerShape(24.dp)).padding(16.dp)) {
        Text(label, color = if (dark) Ink else Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Box(Modifier.align(Alignment.BottomStart).size(width = 56.dp, height = 8.dp).background(if (dark) Amber else Color.White.copy(alpha = 0.6f), CircleShape))
    }
}

@Composable
private fun RoundSteps() {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth(0.9f)) {
        listOf("Idea" to "Closed", "Prototype" to "Open", "Final pitch" to "Soon").forEachIndexed { i, (name, state) ->
            val open = state == "Open"
            Row(
                Modifier.fillMaxWidth().background(if (open) Color.White else Color.White.copy(alpha = 0.12f), RoundedCornerShape(18.dp)).padding(horizontal = 16.dp, vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(Modifier.size(28.dp).background(if (open) Amber else Color.White.copy(alpha = 0.2f), CircleShape), contentAlignment = Alignment.Center) {
                    Text("${i + 1}", color = if (open) Ink else Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
                Text(name, color = if (open) Ink else Color.White, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(start = 12.dp).weight(1f))
                Text(state, color = if (open) Violet else Color.White.copy(alpha = 0.7f), fontSize = 13.sp, fontWeight = FontWeight.Medium)
            }
        }
    }
}

@Composable
private fun CertificateCard() {
    Box(Modifier.fillMaxWidth(0.88f).background(Color.White, RoundedCornerShape(24.dp)).padding(20.dp)) {
        Column {
            Text("Certificate of participation", color = Ink, fontWeight = FontWeight.Bold, fontSize = 18.sp)
            Text("Sample, with a placeholder name", color = Ink.copy(alpha = 0.6f), fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
            Spacer(Modifier.height(20.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(28.dp).background(Color(0xFF15803D), CircleShape), contentAlignment = Alignment.Center) {
                    Text("✓", color = Color.White, fontWeight = FontWeight.Bold)
                }
                Text("Verified by code", color = Ink, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(start = 10.dp))
            }
        }
    }
}
