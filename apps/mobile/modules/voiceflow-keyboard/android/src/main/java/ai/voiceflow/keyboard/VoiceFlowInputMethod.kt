package ai.voiceflow.keyboard

import android.content.Context
import android.inputmethodservice.InputMethodService
import android.text.InputType
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

class VoiceFlowInputMethod : InputMethodService() {
    override fun onCreateInputView(): View {
        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(18, 12, 18, 12)
        }
        val status = TextView(this).apply { text = "Prepare reviewed text in the VoiceFlow app." }
        val insert = Button(this).apply {
            text = "Insert prepared text"
            setOnClickListener {
                val editor = currentInputEditorInfo
                val connection = currentInputConnection
                status.text = if (editor == null || connection == null || sensitive(editor)) {
                    "Insertion is unavailable in this field."
                } else if (PreparedTranscript.use { connection.commitText(it, 1) }) {
                    "Prepared text inserted."
                } else {
                    "No prepared text or the editor rejected the insertion."
                }
            }
        }
        val next = Button(this).apply {
            text = "Change keyboard"
            setOnClickListener {
                (getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).showInputMethodPicker()
            }
        }
        panel.addView(status)
        panel.addView(insert)
        panel.addView(next)
        return panel
    }

    private fun sensitive(info: EditorInfo): Boolean {
        if (info.inputType and InputType.TYPE_MASK_CLASS != InputType.TYPE_CLASS_TEXT ||
            info.imeOptions and EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING != 0) return true
        return when (info.inputType and InputType.TYPE_MASK_VARIATION) {
            InputType.TYPE_TEXT_VARIATION_PASSWORD,
            InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD,
            InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD -> true
            else -> false
        }
    }
}
