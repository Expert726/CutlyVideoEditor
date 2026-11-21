package com.cutly.engine.text

import android.content.Context
import android.graphics.Typeface
import android.util.Log

/** Typefaces from assets/fonts/<id>.ttf (the same files React Native uses for the font picker). */
object FontCache {
    private val cache = HashMap<String, Typeface>()

    @Synchronized
    fun get(ctx: Context, id: String): Typeface {
        if (id == "default" || id.isEmpty()) return Typeface.DEFAULT
        return cache.getOrPut(id) {
            runCatching { Typeface.createFromAsset(ctx.assets, "fonts/$id.ttf") }
                .onFailure { Log.w("Cutly", "font $id missing, using default") }
                .getOrDefault(Typeface.DEFAULT)
        }
    }
}
