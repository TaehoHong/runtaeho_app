package com.hongtaeho.app.health

import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Toast
import com.hongtaeho.app.R

/** Keep the Health Connect permission request on the task stack, even before sign-in. */
class HealthPrivacyActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val policy = Uri.parse("https://vanilla-sweater-ab7.notion.site/358405e9dd3881c49861cde62269fc8b")
        AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle(R.string.health_privacy_title)
            .setMessage(R.string.health_privacy_usage)
            .setNegativeButton(android.R.string.cancel, null)
            .setPositiveButton(R.string.health_privacy_full) { _, _ ->
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, policy))
                } catch (_: ActivityNotFoundException) {
                    Toast.makeText(this, policy.toString(), Toast.LENGTH_LONG).show()
                }
            }
            .setOnDismissListener { finish() }
            .show()
    }
}
