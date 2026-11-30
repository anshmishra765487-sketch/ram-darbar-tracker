package com.ramdarbar.tracker;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Saves a base64 PDF into the phone's public Download folder and opens it.
 * This is what makes Bilty PDF download actually work inside the app WebView.
 */
@CapacitorPlugin(name = "BiltySaver")
public class BiltySaverPlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        String fileName = call.getString("fileName", "bilty.pdf");
        String data = call.getString("data");

        if (data == null || data.isEmpty()) {
            call.reject("PDF data missing");
            return;
        }

        try {
            byte[] bytes = Base64.decode(data, Base64.DEFAULT);
            String displayName = sanitize(fileName);
            String savedPath;
            Uri uri;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = getContext().getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, displayName);
                values.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
                values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                values.put(MediaStore.MediaColumns.IS_PENDING, 1);

                uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    call.reject("Download folder me file create nahi hui");
                    return;
                }

                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) throw new IllegalStateException("Output stream null");
                    out.write(bytes);
                    out.flush();
                }

                ContentValues done = new ContentValues();
                done.put(MediaStore.MediaColumns.IS_PENDING, 0);
                resolver.update(uri, done, null, null);

                savedPath = Environment.DIRECTORY_DOWNLOADS + "/" + displayName;
            } else {
                File dir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) dir = getContext().getFilesDir();
                if (!dir.exists() && !dir.mkdirs()) {
                    call.reject("Download folder create nahi hua");
                    return;
                }

                File file = new File(dir, displayName);
                try (FileOutputStream out = new FileOutputStream(file)) {
                    out.write(bytes);
                    out.flush();
                }

                savedPath = file.getAbsolutePath();
                uri = FileProvider.getUriForFile(
                        getContext(),
                        getContext().getPackageName() + ".fileprovider",
                        file
                );
            }

            notifyAndOpen("PDF saved: " + savedPath, uri);

            JSObject result = new JSObject();
            result.put("path", savedPath);
            result.put("fileName", displayName);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("PDF save failed: " + e.getMessage(), e);
        }
    }

    private void notifyAndOpen(final String message, final Uri uri) {
        final Activity activity = getActivity();
        if (activity == null) return;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(activity, message, Toast.LENGTH_LONG).show();
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW);
                    intent.setDataAndType(uri, "application/pdf");
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(intent);
                } catch (Exception ignored) {
                    // Koi PDF viewer na ho to bhi file Download folder me save rehti hai.
                }
            }
        });
    }

    private String sanitize(String name) {
        String cleaned = name == null ? "bilty.pdf" : name.replaceAll("[^a-zA-Z0-9._-]", "-");
        if (!cleaned.toLowerCase().endsWith(".pdf")) cleaned = cleaned + ".pdf";
        return cleaned;
    }
}
