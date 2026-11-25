package com.cutly.engine.export

import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.ExportException

/**
 * Error codes sent to JS (promise.reject code). JS turns them into plain words
 * (src/engine/exportErrors.ts). Keep both lists in sync.
 */
object ErrorCode {
    const val FILE_MISSING = "FILE_MISSING"
    const val NO_SPACE = "NO_SPACE"
    const val CODEC_UNSUPPORTED = "CODEC_UNSUPPORTED"
    const val LOW_MEMORY = "LOW_MEMORY"
    const val EXPORT_FAILED = "EXPORT_FAILED"
}

/** A failure we understand. [clipIndex] = which clip (0-based) caused it, if known. */
class EngineError(
    val code: String,
    message: String,
    val clipIndex: Int? = null,
    cause: Throwable? = null,
) : Exception(message, cause)

@OptIn(UnstableApi::class)
object ExportErrors {

    fun fromExportException(e: ExportException): EngineError {
        val code = when {
            causeChainMatches(e) { it is OutOfMemoryError } -> ErrorCode.LOW_MEMORY
            causeChainMatches(e) { isNoSpace(it) } -> ErrorCode.NO_SPACE
            else -> when (e.errorCode) {
                ExportException.ERROR_CODE_IO_FILE_NOT_FOUND,
                ExportException.ERROR_CODE_IO_NO_PERMISSION -> ErrorCode.FILE_MISSING

                ExportException.ERROR_CODE_DECODER_INIT_FAILED,
                ExportException.ERROR_CODE_DECODING_FORMAT_UNSUPPORTED,
                ExportException.ERROR_CODE_ENCODER_INIT_FAILED,
                ExportException.ERROR_CODE_ENCODING_FORMAT_UNSUPPORTED -> ErrorCode.CODEC_UNSUPPORTED

                else -> ErrorCode.EXPORT_FAILED
            }
        }
        return EngineError(code, "${e.errorCodeName}: ${e.message}", cause = e)
    }

    private fun isNoSpace(t: Throwable): Boolean {
        val m = t.message ?: return false
        return m.contains("ENOSPC") || m.contains("No space left", ignoreCase = true)
    }

    private fun causeChainMatches(t: Throwable, test: (Throwable) -> Boolean): Boolean {
        var cur: Throwable? = t
        var depth = 0
        while (cur != null && depth < 20) {
            if (test(cur)) return true
            cur = cur.cause
            depth++
        }
        return false
    }
}
