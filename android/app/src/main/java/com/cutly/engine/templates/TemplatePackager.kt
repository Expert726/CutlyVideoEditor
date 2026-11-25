package com.cutly.engine.templates

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import org.json.JSONArray
import java.io.File
import java.io.InputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

/**
 * Template packages (zip): recipe.json + assets/… + preview.mp4 + cover.jpg.
 * Built by designers ("Save as template"), unpacked on users' phones into files/templates/<id>/<version>/.
 */
object TemplatePackager {

    /**
     * Writes <files>/template-builds/<name>.zip. [filesJson] = [{from, to}] (to = path inside the zip).
     * Returns the zip file.
     */
    fun build(ctx: Context, recipeJson: String, filesJson: String, previewPath: String, coverPath: String, name: String): File {
        require(name.matches(Regex("[A-Za-z0-9_.-]{1,80}"))) { "Bad package name" }
        val dir = File(ctx.filesDir, "template-builds").apply { mkdirs() }
        val out = File(dir, "$name.zip")
        val tmp = File(dir, "$name.zip.part")
        ZipOutputStream(tmp.outputStream().buffered()).use { zip ->
            fun put(path: String, input: InputStream) {
                zip.putNextEntry(ZipEntry(path))
                input.use { it.copyTo(zip) }
                zip.closeEntry()
            }
            put("recipe.json", recipeJson.byteInputStream())
            val files = JSONArray(filesJson)
            for (i in 0 until files.length()) {
                val f = files.getJSONObject(i)
                put(f.getString("to"), open(ctx, f.getString("from")))
            }
            put("preview.mp4", open(ctx, previewPath))
            put("cover.jpg", open(ctx, coverPath))
        }
        out.delete()
        check(tmp.renameTo(out)) { "Could not save the package" }
        return out
    }

    /** Unzips into [destDir] (replaced if it exists). Rejects entries that try to leave the folder. */
    fun unzip(ctx: Context, zipUri: String, destDir: String) {
        val dest = File(destDir)
        require(dest.canonicalPath.startsWith(File(ctx.filesDir, "templates").canonicalPath)) { "Bad template folder" }
        val tmp = File(dest.parentFile, dest.name + ".part")
        tmp.deleteRecursively()
        tmp.mkdirs()
        ZipInputStream(open(ctx, zipUri).buffered()).use { zip ->
            var e = zip.nextEntry
            while (e != null) {
                val target = File(tmp, e.name)
                require(target.canonicalPath.startsWith(tmp.canonicalPath + File.separator)) { "Bad zip entry ${e.name}" }
                if (e.isDirectory) target.mkdirs() else {
                    target.parentFile?.mkdirs()
                    target.outputStream().use { zip.copyTo(it) }
                }
                e = zip.nextEntry
            }
        }
        check(File(tmp, "recipe.json").exists()) { "Not a Cutly template (recipe.json missing)" }
        dest.deleteRecursively()
        check(tmp.renameTo(dest)) { "Could not install the template" }
    }

    /** recipe.json of an installed template (only inside files/templates). */
    fun readRecipe(ctx: Context, dir: String): String {
        val f = File(dir, "recipe.json")
        require(f.canonicalPath.startsWith(File(ctx.filesDir, "templates").canonicalPath + File.separator)) { "Bad template folder" }
        return f.readText()
    }

    /** Deletes a folder inside files/ (template cache cleanup). */
    fun deleteFolder(ctx: Context, path: String) {
        val f = File(path)
        require(f.canonicalPath.startsWith(ctx.filesDir.canonicalPath + File.separator)) { "Bad folder" }
        f.deleteRecursively()
    }

    /** Opens Android's share sheet for a file made by Cutly (template zip). */
    fun share(ctx: Context, path: String) {
        val file = File(path)
        val uri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.files", file)
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "application/zip"
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        ctx.startActivity(Intent.createChooser(send, "Save or share template").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    private fun open(ctx: Context, uriOrPath: String): InputStream {
        val uri = Uri.parse(uriOrPath)
        return when (uri.scheme) {
            null, "" -> File(uriOrPath).inputStream()
            "file" -> File(uri.path!!).inputStream()
            "asset" -> ctx.assets.open(uri.path.orEmpty().removePrefix("/"))
            else -> requireNotNull(ctx.contentResolver.openInputStream(uri)) { "Can't open $uriOrPath" }
        }
    }
}
