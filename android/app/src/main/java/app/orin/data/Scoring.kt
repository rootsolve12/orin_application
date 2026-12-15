package app.orin.data

/** Pure scoring helpers for the evaluator desk, kept apart from the screens so they can be tested. */

/** The most a rubric can award. */
fun maxTotal(rubric: List<RubricItem>): Double = rubric.sumOf { it.max }

/** Reads a typed score. Blank is not an answer; anything outside 0..max is not valid. Commas count as decimal points. */
fun parseScore(text: String, max: Double): Double? {
    val v = text.trim().replace(',', '.').toDoubleOrNull() ?: return null
    return if (v in 0.0..max) v else null
}

/** The running total of every criterion that has a valid score so far. */
fun runningTotal(rubric: List<RubricItem>, values: Map<String, String>): Double =
    rubric.sumOf { parseScore(values[it.name].orEmpty(), it.max) ?: 0.0 }

/** True when every criterion has a valid score. */
fun isComplete(rubric: List<RubricItem>, values: Map<String, String>): Boolean =
    rubric.isNotEmpty() && rubric.all { parseScore(values[it.name].orEmpty(), it.max) != null }

/** How many criteria still need a score. */
fun missingCount(rubric: List<RubricItem>, values: Map<String, String>): Int =
    rubric.count { parseScore(values[it.name].orEmpty(), it.max) == null }

/** Progress through a review queue. Conflicts are left out because the judge will not score them. */
data class QueueProgress(val done: Int, val total: Int, val drafts: Int, val conflicts: Int) {
    val left get() = total - done
    val fraction get() = if (total == 0) 0f else done.toFloat() / total
}

fun queueProgress(rows: List<QueueRow>): QueueProgress {
    val conflicts = rows.count { it.status == "conflict" }
    return QueueProgress(
        done = rows.count { it.status == "done" },
        total = rows.size - conflicts,
        drafts = rows.count { it.status == "draft" },
        conflicts = conflicts,
    )
}

/** Shows a score without a trailing ".0". */
fun scoreText(v: Double): String = if (v % 1.0 == 0.0) v.toInt().toString() else "%.1f".format(v)
