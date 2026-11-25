package com.cutly.engine.storage

import android.content.Context
import org.json.JSONObject
import java.io.File

/** Small app settings in <files>/settings.json (e.g. drafts sort). Values are strings. */
object SettingsStore {
    private fun file(ctx: Context) = File(ctx.filesDir, "settings.json")

    @Synchronized
    private fun read(ctx: Context): JSONObject = runCatching { JSONObject(file(ctx).readText()) }.getOrDefault(JSONObject())

    fun get(ctx: Context, key: String): String? = read(ctx).optString(key).takeIf { read(ctx).has(key) }

    @Synchronized
    fun set(ctx: Context, key: String, value: String) {
        val json = read(ctx).put(key, value)
        val tmp = File(ctx.filesDir, "settings.json.tmp")
        tmp.writeText(json.toString())
        if (!tmp.renameTo(file(ctx))) { file(ctx).delete(); tmp.renameTo(file(ctx)) }
    }
}
