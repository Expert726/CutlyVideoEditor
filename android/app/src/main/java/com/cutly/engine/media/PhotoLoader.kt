package com.cutly.engine.media

import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.util.BitmapLoader
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSourceBitmapLoader

/**
 * Decodes photos for the engine. Phone photos are 12–200 MP; decoding them at full size can
 * run out of memory or exceed the GPU's max texture size (often 4096 px on low-end phones).
 * Output is at most 1920 px, so we downsample to <= 2048 px (EXIF rotation is applied by Media3).
 */
@OptIn(UnstableApi::class)
object PhotoLoader {
    private const val MAX_DIMENSION_PX = 2048

    fun create(ctx: Context): BitmapLoader =
        DataSourceBitmapLoader.Builder(ctx).setMaximumOutputDimension(MAX_DIMENSION_PX).build()
}
