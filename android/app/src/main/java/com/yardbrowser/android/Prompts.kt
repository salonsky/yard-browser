package com.yardbrowser.android

import android.app.AlertDialog
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.graphics.Color
import android.net.Uri
import android.text.InputType
import android.view.View
import android.widget.EditText
import android.widget.GridLayout
import android.widget.LinearLayout
import org.mozilla.geckoview.AllowOrDeny
import org.mozilla.geckoview.GeckoResult
import org.mozilla.geckoview.GeckoSession
import org.mozilla.geckoview.GeckoSession.PromptDelegate
import org.mozilla.geckoview.GeckoSession.PromptDelegate.PromptResponse
import java.util.Calendar
import java.util.Locale

/**
 * What websites ask for: alerts, confirm boxes, drop-down lists, file
 * pickers, dates, colours, sign-in boxes, pop-up windows.
 */
class Prompts(private val act: MainActivity) : PromptDelegate {
    private val pal get() = act.pal

    private fun builder(): AlertDialog.Builder = AlertDialog.Builder(
        act, if (pal.dark || pal.private) android.R.style.Theme_DeviceDefault_Dialog_Alert else android.R.style.Theme_DeviceDefault_Light_Dialog_Alert
    )

    /** Shows a dialog for a prompt; the page can also close it itself. */
    private fun show(prompt: PromptDelegate.BasePrompt, result: GeckoResult<PromptResponse>, b: AlertDialog.Builder, onCancel: () -> Unit) {
        if (act.isFinishing) { result.complete(prompt.dismiss()); return }
        val d = b.create()
        d.setOnCancelListener { onCancel() }
        prompt.setDelegate(object : PromptDelegate.PromptInstanceDelegate {
            override fun onPromptDismiss(p: PromptDelegate.BasePrompt) { d.dismiss() }
        })
        d.show()
    }

    private fun once(result: GeckoResult<PromptResponse>): (PromptResponse) -> Unit {
        var done = false
        return { r -> if (!done) { done = true; result.complete(r) } }
    }

    override fun onAlertPrompt(session: GeckoSession, prompt: PromptDelegate.AlertPrompt): GeckoResult<PromptResponse> {
        val res = GeckoResult<PromptResponse>(); val finish = once(res)
        show(prompt, res, builder().setTitle(prompt.title?.takeIf { it.isNotBlank() } ?: hostTitle()).setMessage(prompt.message)
            .setPositiveButton(android.R.string.ok) { _, _ -> finish(prompt.dismiss()) }) { finish(prompt.dismiss()) }
        return res
    }

    override fun onButtonPrompt(session: GeckoSession, prompt: PromptDelegate.ButtonPrompt): GeckoResult<PromptResponse> {
        val res = GeckoResult<PromptResponse>(); val finish = once(res)
        show(prompt, res, builder().setTitle(prompt.title?.takeIf { it.isNotBlank() } ?: hostTitle()).setMessage(prompt.message)
            .setPositiveButton(android.R.string.ok) { _, _ -> finish(prompt.confirm(PromptDelegate.ButtonPrompt.Type.POSITIVE)) }
            .setNegativeButton(android.R.string.cancel) { _, _ -> finish(prompt.confirm(PromptDelegate.ButtonPrompt.Type.NEGATIVE)) }) {
            finish(prompt.confirm(PromptDelegate.ButtonPrompt.Type.NEGATIVE))
        }
        return res
    }

    private fun field(text: String?, hint: String? = null, type: Int = InputType.TYPE_CLASS_TEXT): EditText = EditText(act).apply {
        setText(text ?: ""); this.hint = hint; inputType = type; setSingleLine(true)
        setTextColor(pal.text); setHintTextColor(pal.faint)
    }

    private fun boxed(vararg views: View): View = LinearLayout(act).apply {
        orientation = LinearLayout.VERTICAL
        val p = act.dp(20); setPadding(p, act.dp(8), p, 0)
        views.forEach { addView(it) }
    }

    override fun onTextPrompt(session: GeckoSession, prompt: PromptDelegate.TextPrompt): GeckoResult<PromptResponse> {
        val res = GeckoResult<PromptResponse>(); val finish = once(res)
        val f = field(prompt.defaultValue)
        show(prompt, res, builder().setTitle(prompt.title?.takeIf { it.isNotBlank() } ?: hostTitle()).setMessage(prompt.message).setView(boxed(f))
            .setPositiveButton(android.R.string.ok) { _, _ -> finish(prompt.confirm(f.text.toString())) }
            .setNegativeButton(android.R.string.cancel) { _, _ -> finish(prompt.dismiss()) }) { finish(prompt.dismiss()) }
        return res
    }

    override fun onAuthPrompt(session: GeckoSession, prompt: PromptDelegate.AuthPrompt): GeckoResult<PromptResponse> {
        val res = GeckoResult<PromptResponse>(); val finish = once(res)
        val o = prompt.authOptions
        val onlyPassword = (o.flags and PromptDelegate.AuthPrompt.AuthOptions.Flags.ONLY_PASSWORD) != 0
        val user = field(o.username, "User name")
        val pass = field(o.password, "Password", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        val box = if (onlyPassword) boxed(pass) else boxed(user, pass)
        show(prompt, res, builder().setTitle(prompt.title ?: "Sign in").setMessage(prompt.message).setView(box)
            .setPositiveButton("Sign in") { _, _ ->
                finish(if (onlyPassword) prompt.confirm(pass.text.toString()) else prompt.confirm(user.text.toString(), pass.text.toString()))
            }
            .setNegativeButton(android.R.string.cancel) { _, _ -> finish(prompt.dismiss()) }) { finish(prompt.dismiss()) }
        return res
    }

    /** Drop-down lists (<select>) and menus. */
    override fun onChoicePrompt(session: GeckoSession, prompt: PromptDelegate.ChoicePrompt): GeckoResult<PromptResponse> {
        val res = GeckoResult<PromptResponse>(); val finish = once(res)
        // Groups are flattened, with the group name shown as a heading.
        val flat = mutableListOf<PromptDelegate.ChoicePrompt.Choice>()
        val labels = mutableListOf<String>()
        fun add(list: Array<PromptDelegate.ChoicePrompt.Choice>, depth: Int) {
            for (c in list) {
                if (c.separator) continue
                val kids = c.items
                if (kids != null) {
                    flat.add(c); labels.add(c.label.uppercase(Locale.getDefault()))
                    add(kids, depth + 1)
                } else {
                    flat.add(c); labels.add((if (depth > 0) "   " else "") + c.label)
                }
            }
        }
        add(prompt.choices, 0)
        val b = builder().apply { prompt.title?.takeIf { it.isNotBlank() }?.let { setTitle(it) } }
        if (prompt.type == PromptDelegate.ChoicePrompt.Type.MULTIPLE) {
            val checked = BooleanArray(flat.size) { flat[it].selected }
            b.setMultiChoiceItems(labels.toTypedArray(), checked) { d, which, isChecked ->
                val c = flat[which]
                if (c.items != null || c.disabled) { (d as AlertDialog).listView.setItemChecked(which, checked[which]) } else checked[which] = isChecked
            }
            b.setPositiveButton(android.R.string.ok) { _, _ ->
                finish(prompt.confirm(flat.filterIndexed { i, c -> checked[i] && c.items == null }.map { it.id }.toTypedArray()))
            }
            b.setNegativeButton(android.R.string.cancel) { _, _ -> finish(prompt.dismiss()) }
        } else {
            val sel = flat.indexOfFirst { it.selected && it.items == null }
            b.setSingleChoiceItems(labels.toTypedArray(), sel) { d, which ->
                val c = flat[which]
                if (c.items != null || c.disabled) return@setSingleChoiceItems
                finish(prompt.confirm(c)); d.dismiss()
            }
        }
        show(prompt, res, b) { finish(prompt.dismiss()) }
        return res
    }

    override fun onColorPrompt(session: GeckoSession, prompt: PromptDelegate.ColorPrompt): GeckoResult<PromptResponse> {
        val res = GeckoResult<PromptResponse>(); val finish = once(res)
        val colors = listOf("#000000", "#FFFFFF", "#9E9E9E", "#E53935", "#FB8C00", "#FDD835", "#43A047", "#00897B",
            "#039BE5", "#1E88E5", "#3949AB", "#8E24AA", "#D81B60", "#6D4C41", "#DCC18D", "#141B29")
        val hex = field(prompt.defaultValue ?: "#000000", "#RRGGBB")
        var dialog: AlertDialog? = null
        val grid = GridLayout(act).apply { columnCount = 8 }
        colors.forEach { c ->
            grid.addView(View(act).apply {
                background = round(Color.parseColor(c), act.dp(16).toFloat(), act.dp(1), pal.line)
                layoutParams = GridLayout.LayoutParams().apply { width = act.dp(32); height = act.dp(32); setMargins(act.dp(4), act.dp(4), act.dp(4), act.dp(4)) }
                setOnClickListener { finish(prompt.confirm(c.lowercase())); dialog?.dismiss() }
            })
        }
        val b = builder().setTitle("Choose a colour").setView(boxed(grid, hex))
            .setPositiveButton(android.R.string.ok) { _, _ ->
                val v = hex.text.toString().trim()
                finish(if (Regex("^#[0-9a-fA-F]{6}$").matches(v)) prompt.confirm(v.lowercase()) else prompt.dismiss())
            }
            .setNegativeButton(android.R.string.cancel) { _, _ -> finish(prompt.dismiss()) }
        if (act.isFinishing) { res.complete(prompt.dismiss()); return res }
        dialog = b.create().also { d ->
            d.setOnCancelListener { finish(prompt.dismiss()) }
            prompt.setDelegate(object : PromptDelegate.PromptInstanceDelegate { override fun onPromptDismiss(p: PromptDelegate.BasePrompt) { d.dismiss() } })
            d.show()
        }
        return res
    }

    override fun onDateTimePrompt(session: GeckoSession, prompt: PromptDelegate.DateTimePrompt): GeckoResult<PromptResponse> {
        val res = GeckoResult<PromptResponse>(); val finish = once(res)
        val type = prompt.type
        val def = prompt.defaultValue ?: ""
        val cal = Calendar.getInstance()
        Regex("(\\d{4})-(\\d{2})-(\\d{2})").find(def)?.let { m ->
            cal.set(m.groupValues[1].toInt(), m.groupValues[2].toInt() - 1, m.groupValues[3].toInt())
        }
        Regex("(\\d{2}):(\\d{2})").find(def)?.let { m ->
            cal.set(Calendar.HOUR_OF_DAY, m.groupValues[1].toInt()); cal.set(Calendar.MINUTE, m.groupValues[2].toInt())
        }
        val theme = if (pal.dark || pal.private) android.R.style.Theme_DeviceDefault_Dialog_Alert else android.R.style.Theme_DeviceDefault_Light_Dialog_Alert
        fun pickTime(prefix: String) {
            TimePickerDialog(act, theme, { _, h, min ->
                finish(prompt.confirm(prefix + String.format(Locale.US, "%02d:%02d", h, min)))
            }, cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE), android.text.format.DateFormat.is24HourFormat(act)).apply {
                setOnCancelListener { finish(prompt.dismiss()) }
                show()
            }
        }
        fun pickDate(then: (String) -> Unit) {
            DatePickerDialog(act, theme, { _, y, mo, d ->
                then(String.format(Locale.US, "%04d-%02d-%02d", y, mo + 1, d))
            }, cal.get(Calendar.YEAR), cal.get(Calendar.MONTH), cal.get(Calendar.DAY_OF_MONTH)).apply {
                setOnCancelListener { finish(prompt.dismiss()) }
                setButton(android.content.DialogInterface.BUTTON_NEUTRAL, "Clear") { _, _ -> finish(prompt.confirm("")) }
                show()
            }
        }
        when (type) {
            PromptDelegate.DateTimePrompt.Type.DATE -> pickDate { finish(prompt.confirm(it)) }
            PromptDelegate.DateTimePrompt.Type.TIME -> pickTime("")
            PromptDelegate.DateTimePrompt.Type.DATETIME_LOCAL -> pickDate { pickTime(it + "T") }
            else -> { // month and week: typed
                val f = field(def, if (type == PromptDelegate.DateTimePrompt.Type.MONTH) "YYYY-MM" else "YYYY-Www")
                show(prompt, res, builder().setView(boxed(f))
                    .setPositiveButton(android.R.string.ok) { _, _ -> finish(prompt.confirm(f.text.toString().trim())) }
                    .setNegativeButton(android.R.string.cancel) { _, _ -> finish(prompt.dismiss()) }) { finish(prompt.dismiss()) }
            }
        }
        return res
    }

    override fun onFilePrompt(session: GeckoSession, prompt: PromptDelegate.FilePrompt): GeckoResult<PromptResponse> {
        val res = GeckoResult<PromptResponse>()
        val multiple = prompt.type == PromptDelegate.FilePrompt.Type.MULTIPLE
        act.pickFiles(prompt.mimeTypes ?: emptyArray(), multiple) { uris: Array<Uri>? ->
            res.complete(
                when {
                    uris.isNullOrEmpty() -> prompt.dismiss()
                    multiple -> prompt.confirm(act, uris)
                    else -> prompt.confirm(act, uris[0])
                }
            )
        }
        return res
    }

    /** A page wants to open a pop-up window without being tapped. */
    override fun onPopupPrompt(session: GeckoSession, prompt: PromptDelegate.PopupPrompt): GeckoResult<PromptResponse> {
        val res = GeckoResult<PromptResponse>(); val finish = once(res)
        val target = prompt.targetUri?.let { prettyUrl(it).take(80) } ?: "another page"
        show(prompt, res, builder().setTitle("Open pop-up?").setMessage("This page wants to open $target in a new tab.")
            .setPositiveButton("Allow") { _, _ -> finish(prompt.confirm(AllowOrDeny.ALLOW)) }
            .setNegativeButton("Block") { _, _ -> finish(prompt.confirm(AllowOrDeny.DENY)) }) { finish(prompt.confirm(AllowOrDeny.DENY)) }
        return res
    }

    override fun onBeforeUnloadPrompt(session: GeckoSession, prompt: PromptDelegate.BeforeUnloadPrompt): GeckoResult<PromptResponse> {
        val res = GeckoResult<PromptResponse>(); val finish = once(res)
        show(prompt, res, builder().setTitle("Leave this page?").setMessage("Changes you made may not be saved.")
            .setPositiveButton("Leave") { _, _ -> finish(prompt.confirm(AllowOrDeny.ALLOW)) }
            .setNegativeButton("Stay") { _, _ -> finish(prompt.confirm(AllowOrDeny.DENY)) }) { finish(prompt.confirm(AllowOrDeny.DENY)) }
        return res
    }

    override fun onRepostConfirmPrompt(session: GeckoSession, prompt: PromptDelegate.RepostConfirmPrompt): GeckoResult<PromptResponse> {
        val res = GeckoResult<PromptResponse>(); val finish = once(res)
        show(prompt, res, builder().setTitle("Send the form again?").setMessage("Reloading will send the information you entered again (for example a payment).")
            .setPositiveButton("Send again") { _, _ -> finish(prompt.confirm(AllowOrDeny.ALLOW)) }
            .setNegativeButton(android.R.string.cancel) { _, _ -> finish(prompt.confirm(AllowOrDeny.DENY)) }) { finish(prompt.confirm(AllowOrDeny.DENY)) }
        return res
    }

    /** navigator.share() */
    override fun onSharePrompt(session: GeckoSession, prompt: PromptDelegate.SharePrompt): GeckoResult<PromptResponse> {
        val text = listOfNotNull(prompt.text, prompt.uri).joinToString("\n")
        act.share(prompt.title ?: "", text)
        return GeckoResult.fromValue(prompt.confirm(PromptDelegate.SharePrompt.Result.SUCCESS))
    }

    private fun hostTitle(): String = act.app.current?.url?.let { hostOf(it).removePrefix("www.") }?.takeIf { it.isNotBlank() } ?: "This page"
}
