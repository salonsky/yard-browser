package com.yardbrowser.android

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Yard Shortcuts: instructions you save once ("reply to a customer in my
 * style"), with examples of your own writing, and use again in one step.
 * Yard puts the instruction, the examples and your text together and opens
 * the AI you chose with it, signed in with your own account there.
 * Same rules as the desktop app's src/shortcuts.js.
 */
data class Shortcut(val id: String, val name: String, val instruction: String, val examples: String, val ai: String)

object ShortcutLib {
    val AIS = listOf("auto", "claude", "chatgpt", "perplexity")
    val AI_NAMES = listOf("Auto (Yard picks)", "Claude", "ChatGPT", "Perplexity")
    var maxName = 60; private set
    var maxInstruction = 2000; private set
    var maxExamples = 4000; private set
    var maxInput = 4000; private set
    var maxCount = 100; private set
    var starters: List<Shortcut> = emptyList(); private set

    fun load(ctx: Context) {
        if (starters.isNotEmpty()) return
        val j = runCatching { JSONObject(ctx.assets.open("yard-data.json").bufferedReader().use { it.readText() }).optJSONObject("shortcuts") }.getOrNull() ?: return
        j.optJSONObject("limits")?.let {
            maxName = it.optInt("name", 60); maxInstruction = it.optInt("instruction", 2000)
            maxExamples = it.optInt("examples", 4000); maxInput = it.optInt("input", 4000); maxCount = it.optInt("count", 100)
        }
        val a = j.optJSONArray("starters") ?: return
        starters = (0 until a.length()).mapNotNull { i ->
            val o = a.getJSONObject(i)
            make(o.optString("name"), o.optString("instruction"), "", o.optString("ai"), "starter-$i")
        }
    }

    /** A shortcut as it may be saved, or null with no name or no instruction. */
    fun make(name: String, instruction: String, examples: String, ai: String, id: String? = null): Shortcut? {
        val n = name.replace(Regex("\\s+"), " ").trim().take(maxName)
        val ins = instruction.trim().take(maxInstruction)
        if (n.isEmpty() || ins.isEmpty()) return null
        return Shortcut(
            id ?: "sc-${System.currentTimeMillis().toString(36)}-${(Math.random() * 1e8).toLong().toString(36)}",
            n, ins, examples.trim().take(maxExamples), if (ai in AIS) ai else "auto",
        )
    }

    /** What goes to the AI. */
    fun prompt(sc: Shortcut, input: String): String {
        val parts = mutableListOf(sc.instruction.trim())
        if (sc.examples.isNotBlank()) parts += "Examples of how I write (match this style):\n${sc.examples.trim()}"
        val text = input.trim().take(maxInput)
        if (text.isNotEmpty()) parts += "The text:\n$text"
        return parts.joinToString("\n\n")
    }

    /** The site a shortcut opens (Auto picks by the words, like Smart Ask). */
    fun engineFor(sc: Shortcut, prompt: String): Engine {
        val id = if (sc.ai == "auto") YardData.smartPick(prompt).engineId else sc.ai
        val e = YardData.engine(id)
        return if (e.ai && !e.auto) e else YardData.engine("claude")
    }

    /**
     * The words typed in Yard Search, matched to shortcuts: "reply to a customer thanks for coming"
     * uses "Reply to a customer" with "thanks for coming"; "/" lists them all; "/rep" or "rep" lists
     * those that start that way. Exact matches first.
     */
    fun match(text: String, list: List<Shortcut>): List<Pair<Shortcut, String?>> {
        val raw = text.trim()
        val slash = raw.startsWith("/")
        val t = raw.removePrefix("/").trim()
        val low = t.lowercase()
        if (low.isEmpty()) return if (slash) list.map { it to null } else emptyList()
        val exact = mutableListOf<Pair<Shortcut, String?>>()
        val start = mutableListOf<Pair<Shortcut, String?>>()
        for (sc in list) {
            val n = sc.name.lowercase()
            if (low == n || low.startsWith("$n ") || low.startsWith("$n:")) exact += sc to t.drop(n.length).trimStart(':', ' ')
            else if (low.length >= 2 && (n.startsWith(low) || (slash && n.contains(low)))) start += sc to null
        }
        return exact + start
    }
}

class ShortcutStore(private val ctx: Context) {
    private val list = mutableListOf<Shortcut>()
    init {
        Io.read(ctx, "shortcuts.json")?.let { s ->
            runCatching {
                val a = JSONArray(s)
                for (i in 0 until a.length()) a.getJSONObject(i).let {
                    ShortcutLib.make(it.optString("name"), it.optString("instruction"), it.optString("examples"), it.optString("ai"), it.optString("id").ifBlank { null })
                        ?.let { sc -> list.add(sc) }
                }
            }
        }
    }
    val all: List<Shortcut> get() = list
    val full get() = list.size >= ShortcutLib.maxCount

    fun has(name: String) = list.any { it.name.equals(name, ignoreCase = true) }

    /** Adds a new one, or replaces the one with the same id. */
    fun put(sc: Shortcut) {
        val i = list.indexOfFirst { it.id == sc.id }
        if (i >= 0) list[i] = sc else if (!full) list.add(sc)
        save()
    }

    fun remove(id: String) { list.removeAll { it.id == id }; save() }

    private fun save() {
        val a = JSONArray()
        list.forEach { a.put(JSONObject().put("id", it.id).put("name", it.name).put("instruction", it.instruction).put("examples", it.examples).put("ai", it.ai)) }
        Io.write(ctx, "shortcuts.json", a.toString())
    }
}
