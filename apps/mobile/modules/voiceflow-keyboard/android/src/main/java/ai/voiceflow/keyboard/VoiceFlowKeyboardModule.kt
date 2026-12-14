package ai.voiceflow.keyboard

import android.os.SystemClock
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

internal object PreparedTranscript {
    private var text: String? = null
    private var expiresAt: Long = 0

    @Synchronized
    fun prepare(value: String) {
        require(value.isNotBlank() && value.length <= 30_000) { "Prepare up to 30,000 characters." }
        text = value
        expiresAt = SystemClock.elapsedRealtime() + 5 * 60 * 1000
    }

    @Synchronized
    fun use(deliver: (String) -> Boolean): Boolean {
        val stored = text ?: return false
        if (SystemClock.elapsedRealtime() >= expiresAt) {
            text = null
            return false
        }
        if (!deliver(stored)) return false
        text = null
        return true
    }
}

class VoiceFlowKeyboardModule : Module() {
    override fun definition() = ModuleDefinition {
        Name("VoiceFlowKeyboard")
        AsyncFunction("prepare") { text: String -> PreparedTranscript.prepare(text) }
    }
}
