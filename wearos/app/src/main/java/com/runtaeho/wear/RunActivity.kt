package com.runtaeho.wear

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.os.*
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.AbsoluteSizeSpan
import android.text.style.ForegroundColorSpan
import android.view.*
import android.widget.*
import com.runtaeho.watchsync.WatchStore
import org.json.JSONObject

class RunActivity : Activity() {
    private enum class Page { HOME, RUN, PHONE, RESULT, SETTINGS, UNITS, LAYOUT, PICKER }
    private var page = Page.HOME
    private var selectedSlot = 0
    private var startRequested = false
    private var countdown: RunCountdownView? = null
    private var summary: JSONObject? = null
    private var displayedRun: JSONObject? = null
    private lateinit var preferences: RunDisplayPreferences
    private lateinit var content: LinearLayout
    private lateinit var status: TextView
    private var primary: Button? = null
    private var end: Button? = null
    private val hold = FinishHold()
    private val holdTick = Runnable { advanceHold() }
    private var avatarHost: TextView? = null
    private var avatar: RunAvatarDrawable? = null
    private var celebrateUntil = 0L
    private var resumed = false
    private val tiles = mutableListOf<TextView>()
    private val handler = Handler(Looper.getMainLooper())
    private val store by lazy { WatchStore(this) }
    // Approved Figma colors; Roboto is Android's native sans-serif face.
    private val dark = Color.rgb(32, 32, 32)
    private val accent = Color.rgb(89, 236, 58)
    private val white = Color.rgb(248, 248, 248)
    private val muted = Color.rgb(180, 180, 180)
    private val surface = Color.argb(24, 248, 248, 248)
    private val control = Color.rgb(65, 65, 67)
    private val scale get() = (resources.configuration.screenWidthDp / 240f).coerceIn(.8f, 1.3f)
    private val refresh = object : Runnable {
        override fun run() { refreshRecord(); handler.postDelayed(this, 1000) }
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        preferences = RunDisplayPreferences(try { store.read("display-settings") } catch (_: Exception) { null })
        displayedRun = store.recoverActive()
        page = savedInstanceState?.getString("page")?.let { name -> Page.entries.find { it.name == name } }
            ?: if (displayedRun == null) Page.HOME else Page.RUN
        if (page == Page.RESULT || page == Page.PHONE) page = if (displayedRun == null) Page.HOME else Page.RUN
        selectedSlot = savedInstanceState?.getInt("slot", 0)?.coerceIn(0, 3) ?: 0
        startRequested = savedInstanceState?.getBoolean("startRequested") ?: false
        show(page)
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT) { navigateBack() }
        WatchDataService.retry(this)
        if (displayedRun != null && hasActivityPermission() && WatchDataService.onControl == null)
            send("RECOVER")
    }
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        WatchDataService.retry(applicationContext)
    }
    override fun onSaveInstanceState(outState: Bundle) {
        outState.putString("page", page.name); outState.putInt("slot", selectedSlot)
        outState.putBoolean("startRequested", startRequested)
        super.onSaveInstanceState(outState)
    }
    override fun onResume() {
        super.onResume()
        resumed = true
        handler.post(refresh)
        WatchDataService.retryPreparation(this)
        if (page == Page.HOME && intent.data?.host != "phone-run" && hasActivityPermission() &&
            checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
            val owner = store.read("owner")?.optString("ownerUserId") ?: return
            val now = SystemClock.elapsedRealtime()
            if ((owner.toLongOrNull() ?: 0) > 0 && WatchDataService.remote.current(now) == null &&
                RunService.local.current(now) == null && !WatchDataService.phoneActive(owner)) {
                RunService.local.enter(owner, now)
                send("LOCAL_PREPARE")
            }
        }
    }
    override fun onPause() {
        cancelHold()
        resumed = false
        RunService.leaveHome()
        if (countdown != null) show(Page.HOME)
        avatar?.stop()
        handler.removeCallbacks(refresh)
        super.onPause()
    }
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (!hasFocus) cancelHold()
        if (hasFocus) updateAvatar() else avatar?.stop()
    }
    @SuppressLint("GestureBackNavigation") // API30-32 fallback; API33+ dispatcher registered above.
    @Deprecated("Legacy physical back support")
    override fun onBackPressed() { navigateBack() }
    private fun navigateBack() {
        if (countdown != null) { show(Page.HOME); return }
        when (page) {
            Page.RESULT -> dismissResult()
            Page.PICKER -> show(Page.LAYOUT)
            Page.UNITS, Page.LAYOUT -> show(Page.SETTINGS)
            Page.SETTINGS -> show(if (displayedRun == null) Page.HOME else Page.RUN)
            else -> finish()
        }
    }
    private fun show(next: Page) {
        cancelHold()
        if (page == Page.HOME && (next != page || countdown != null)) RunService.leaveHome()
        countdown = null
        avatar?.stop()
        avatar = null
        avatarHost = null
        page = next; tiles.clear(); primary = null; end = null
        val round = resources.configuration.isScreenRound
        val main = next == Page.HOME || next == Page.RUN || next == Page.PHONE || next == Page.RESULT
        content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            if (main || next == Page.LAYOUT) {
                gravity = Gravity.CENTER
                val side = dp(20f * scale)
                setPadding(side, 0, side, if (!main && round) dp(24f) else 0)
            } else {
                gravity = Gravity.CENTER_HORIZONTAL
                val side = dp(if (round) 30f * scale else 16f)
                setPadding(side, dp(if (round) 24f * scale else 12f), side, dp(if (round) 28f * scale else 16f))
            }
        }
        status = text("", 11f, muted).apply { visibility = View.GONE }
        when (next) {
            Page.HOME, Page.RUN, Page.RESULT, Page.PHONE -> {
                val isHome = next == Page.HOME
                val width = resources.configuration.screenWidthDp
                val compact = round && width < 192
                val controls = LinearLayout(this).apply { gravity = Gravity.CENTER }
                when (next) {
                    Page.HOME -> home(controls)
                    Page.RUN, Page.PHONE -> running(controls)
                    else -> summaryView(controls)
                }
                setContentView(LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    gravity = Gravity.CENTER_HORIZONTAL
                    setBackgroundColor(dark)
                    val inset = if (compact) 14f else if (round) width * .1f else 10f
                    setPadding(0, dp(if (compact) 5f else 8f), 0, dp(inset))
                    addView(content, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
                    val fraction = if (!round) .86f else if (isHome) .68f else .62f
                    addView(controls, LinearLayout.LayoutParams(dp((width * fraction).coerceAtLeast(108f)), dp(48f)))
                })
            }
            Page.SETTINGS -> {
                header("설정") { show(if (displayedRun == null) Page.HOME else Page.RUN) }
                row("단위", preferences.unit) { show(Page.UNITS) }
                row("러닝 화면", "›") { show(Page.LAYOUT) }
                permissionRow("GPS 경로", Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
                permissionRow("심박 측정", if (Build.VERSION.SDK_INT >= 36) "android.permission.health.READ_HEART_RATE" else Manifest.permission.BODY_SENSORS)
                if (Build.VERSION.SDK_INT >= 33) permissionRow("운동 알림", Manifest.permission.POST_NOTIFICATIONS)
            }
            Page.UNITS -> {
                header("단위") { show(Page.SETTINGS) }
                unitOption("KPH", "km · min/km · km/h")
                unitOption("MPH", "mi · min/mi · mph")
            }
            Page.LAYOUT -> {
                header("러닝 화면") { show(Page.SETTINGS) }
                metricTiles(true)
            }
            Page.PICKER -> picker()
        }
        if (!main) setContentView(ScrollView(this).apply { setBackgroundColor(dark); isFillViewport = true; addView(content) })
        renderMetrics()
        if (next == Page.RUN || next == Page.PHONE || next == Page.LAYOUT) content.post { renderMetrics() }
        updateAvatar()
    }
    private fun home(controls: LinearLayout) {
        avatarHost = text("야외 러닝", 18f, white).apply { typeface = Typeface.DEFAULT_BOLD }
        content.addView(avatarHost)
        content.addView(status)
        primary = button("▶ 시작", true) { requestStart() }.apply {
            background = capsule(accent); fitControlLabel(16); contentDescription = "시작"
        }
        controls.addView(primary, LinearLayout.LayoutParams(0, dp(48f), 1f).apply { marginEnd = dp(8f) })
        controls.addView(button("⚙︎", false) { show(Page.SETTINGS) }.apply {
            background = capsule(control); textSize = 23f; contentDescription = "설정"
        }, LinearLayout.LayoutParams(dp(48f), dp(48f)))
    }
    private val currentRun get() = (if (page == Page.PHONE) summary else displayedRun)?.takeIf {
        RunRecovery.canControl(it, store.read("owner")?.optString("ownerUserId"))
    }
    private val checkingRun get() = page == Page.RUN && (RunService.recovering || WatchDataService.onControl == null)
    private fun running(controls: LinearLayout) {
        content.addView(status, params(17))
        metricTiles(false)
        primary = button("Ⅱ", true) {
            when (if (checkingRun) null else currentRun?.optString("state")) {
                "ACTIVE" -> send("PAUSE")
                "PAUSED", "INTERRUPTED" -> send("RESUME")
                else -> send("RECOVER")
            }
        }.apply { background = capsule(accent); textSize = 22f; typeface = Typeface.DEFAULT_BOLD }
        avatarHost = tiles[0]
        end = button("종료", false) {
            Toast.makeText(this, "3초간 눌러 종료하세요", Toast.LENGTH_SHORT).show()
        }.apply {
            background = capsule(control)
            fitControlLabel(14)
            contentDescription = "3초간 눌러 러닝 종료"
            setOnTouchListener { view, event ->
                when (event.actionMasked) {
                    MotionEvent.ACTION_DOWN -> beginHold(event.eventTime)
                    MotionEvent.ACTION_MOVE, MotionEvent.ACTION_UP -> {
                        if (event.x < 0 || event.y < 0 || event.x >= view.width || event.y >= view.height) cancelHold()
                        else if (event.actionMasked == MotionEvent.ACTION_UP) {
                            if (advanceHold(event.eventTime)) view.performClick()
                            cancelHold()
                        }
                    }
                    MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_POINTER_DOWN, MotionEvent.ACTION_OUTSIDE -> cancelHold()
                }
                true
            }
            setOnKeyListener { _, code, event ->
                if (code != KeyEvent.KEYCODE_DPAD_CENTER && code != KeyEvent.KEYCODE_ENTER && code != KeyEvent.KEYCODE_SPACE)
                    return@setOnKeyListener false
                if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) beginHold(event.eventTime)
                if (event.action == KeyEvent.ACTION_UP) {
                    if (!event.isCanceled) advanceHold(event.eventTime)
                    cancelHold()
                }
                true
            }
        }
        controls.addView(primary, LinearLayout.LayoutParams(0, dp(48f), 1f).apply { marginEnd = dp(8f) })
        controls.addView(end, LinearLayout.LayoutParams(dp(52f), dp(48f)))
    }
    private fun beginHold(at: Long) {
        val id = currentRun?.optString("sessionId") ?: return
        hold.begin(id, at)
        advanceHold()
    }
    private fun cancelHold() {
        handler.removeCallbacks(holdTick)
        hold.cancel()
        end?.text = "종료"
    }
    private fun advanceHold(at: Long = SystemClock.uptimeMillis()): Boolean {
        handler.removeCallbacks(holdTick)
        val valid = resumed && hasWindowFocus() && !isFinishing && end?.isEnabled == true &&
            getSystemService(PowerManager::class.java).isInteractive
        val digit = hold.advance(if (valid) currentRun?.optString("sessionId") else null, at)
        if (digit == null || digit == 0) {
            cancelHold()
            if (digit == 0) send("END")
            return false
        }
        end?.text = digit.toString()
        handler.postDelayed(holdTick, 1000)
        return true
    }
    private fun metricTiles(editing: Boolean) {
        val height = (48f * scale).coerceAtLeast(48f)
        content.addView(metricTile(0, editing), params(if (editing) 52 else (60 * scale).toInt().coerceAtLeast(48)))
        val bottom = LinearLayout(this).apply { gravity = Gravity.CENTER }
        for (slot in 1..3) {
            if (slot > 1) bottom.addView(View(this).apply { setBackgroundColor(control) },
                LinearLayout.LayoutParams(dp(1f), dp(26f)))
            bottom.addView(metricTile(slot, editing), LinearLayout.LayoutParams(0, dp(height), 1f))
        }
        content.addView(bottom)
    }
    private fun metricTile(slot: Int, editing: Boolean): TextView = text("", 20f, white).apply {
        gravity = Gravity.CENTER; isClickable = true; isFocusable = true
        minHeight = dp(48f)
        typeface = Typeface.DEFAULT_BOLD
        if (editing) background = rounded(surface, muted)
        setOnClickListener {
            if (editing) { selectedSlot = slot; show(Page.PICKER) }
            else if (updatePreferences { preferences.cycle(slot); true }) {
                performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                background = rounded(Color.argb(35, 89, 236, 58), accent)
                handler.postDelayed({ if (!isFinishing) background = null }, 220)
                renderMetrics()
            }
        }
        tiles.add(this)
    }
    private fun picker() {
        content.addView(SlotPreview(this, selectedSlot, accent, muted), LinearLayout.LayoutParams(dp(32f), dp(24f)))
        header("전환할 지표") { show(Page.LAYOUT) }
        val checks = mutableListOf<Pair<String, CheckBox>>()
        RunDisplayPreferences.labels.forEach { (id, label) ->
            val check = CheckBox(this).apply {
                text = label; textSize = 14f; typeface = Typeface.create("sans-serif", Typeface.NORMAL)
                setTextColor(white); gravity = Gravity.CENTER_VERTICAL
                isChecked = id in preferences.selected(selectedSlot)
                buttonTintList = android.content.res.ColorStateList(arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()), intArrayOf(accent, muted))
                background = rounded(if (isChecked) Color.argb(30, 89, 236, 58) else surface)
                setPadding(dp(8f), 0, dp(8f), 0)
                setOnClickListener {
                    if (!updatePreferences { preferences.toggle(selectedSlot, id) }) {
                        isChecked = id in preferences.selected(selectedSlot)
                        Toast.makeText(this@RunActivity, "지표는 1~3개 선택해 주세요", Toast.LENGTH_SHORT).show()
                    }
                    checks.forEach { (metric, view) ->
                        view.isChecked = metric in preferences.selected(selectedSlot)
                        view.background = rounded(if (view.isChecked) Color.argb(30, 89, 236, 58) else surface)
                    }
                }
            }
            checks.add(id to check)
            content.addView(check, params(48).apply { topMargin = dp(4f) })
        }
    }
    private fun unitOption(unit: String, description: String) {
        val chosen = preferences.unit == unit
        val label = "$unit${if (chosen) "  ✓" else ""}\n$description"
        content.addView(button(label, chosen) {
            if (updatePreferences { preferences.setUnit(unit); true }) show(Page.UNITS)
        }.apply { textSize = 12f }, params(56).apply { topMargin = dp(6f) })
    }
    private fun header(title: String, back: () -> Unit) {
        val header = FrameLayout(this)
        header.addView(text(title, 14f, white), FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, dp(48f)))
        header.addView(button("‹", false, back).apply { contentDescription = "뒤로"; background = null },
            FrameLayout.LayoutParams(dp(48f), dp(48f), Gravity.START))
        content.addView(header, params(48))
    }
    private fun row(label: String, value: String, action: () -> Unit) {
        content.addView(button("$label    $value", false, action).apply { textSize = 14f }, params(48).apply { topMargin = dp(6f) })
    }
    private fun updatePreferences(change: () -> Boolean): Boolean {
        val previous = preferences.toJson()
        if (!change()) return false
        return try { store.write("display-settings", preferences.toJson()); true }
        catch (_: Exception) {
            preferences = RunDisplayPreferences(previous)
            Toast.makeText(this, "설정을 저장하지 못했습니다", Toast.LENGTH_SHORT).show(); false
        }
    }
    private fun summaryView(controls: LinearLayout) {
        content.addView(status, params(18))
        status.visibility = View.VISIBLE
        tiles.add(text("", 26f, white).apply {
            typeface = Typeface.DEFAULT_BOLD
            maxLines = 1
            setAutoSizeTextTypeUniformWithConfiguration(12, 26, 1, android.util.TypedValue.COMPLEX_UNIT_SP)
        })
        content.addView(tiles[0], params(42))
        avatarHost = tiles[0]
        val row = LinearLayout(this)
        repeat(2) {
            val tile = text("", 14f, white).apply {
                maxLines = 2
                setAutoSizeTextTypeUniformWithConfiguration(9, 14, 1, android.util.TypedValue.COMPLEX_UNIT_SP)
            }
            tiles.add(tile)
            row.addView(tile, LinearLayout.LayoutParams(0, dp(42f), 1f))
        }
        content.addView(row)
        if (page == Page.RESULT) controls.addView(button("확인", true) { dismissResult() }.apply {
            background = capsule(accent); fitControlLabel(16)
        }, params(48))
    }
    private fun dismissResult() {
        summary = null
        show(Page.HOME)
    }
    private fun refreshRecord() {
        try {
            val previous = displayedRun
            displayedRun = store.read("active")
            if (displayedRun != null) {
                if (page != Page.RUN) {
                    summary = null
                    show(Page.RUN)
                }
            } else if (page == Page.RUN) {
                if (RunService.local.committing && previous == null) return
                val completed = RunService.recentResult?.takeIf {
                    it.optString("completedSessionId") == previous?.optString("sessionId")
                } ?: store.read("status")
                RunService.recentResult = null
                if (completed != null && completed.has("durationMs") &&
                    completed.optString("completedSessionId") == previous?.optString("sessionId") &&
                    completed.optString("ownerUserId") == store.read("owner")?.optString("ownerUserId")) {
                    summary = completed
                    celebrateUntil = SystemClock.uptimeMillis() + RunAvatarDrawable.Motion.FINISH.durationMs
                    show(Page.RESULT)
                } else show(Page.HOME)
            } else if (WatchDataService.phoneRun != null || summary != null) {
                val owner = store.read("owner")?.optString("ownerUserId")
                val phone = WatchDataService.phoneRun?.let { RunMetricDisplay.phoneSummary(it, owner, System.currentTimeMillis()) }
                if (phone != null && phone.optString("state") != "finished") {
                    summary = phone
                    if (page != Page.PHONE) show(Page.PHONE)
                } else if (page == Page.PHONE && phone != null && phone.optString("sessionId") == summary?.optString("sessionId")) {
                    summary = phone
                    celebrateUntil = SystemClock.uptimeMillis() + RunAvatarDrawable.Motion.FINISH.durationMs
                    show(Page.RESULT)
                } else if (page == Page.PHONE || (page == Page.RESULT && owner != summary?.optString("ownerUserId"))) {
                    dismissResult()
                }
            }
            updateAvatar()
            renderMetrics()
        } catch (_: Exception) { status.text = "기록을 읽을 수 없습니다"; status.visibility = View.VISIBLE }
    }
    private fun updateAvatar() {
        val host = avatarHost ?: return
        val cached = WatchDataService.avatar
        val sheet = cached?.takeIf { displayedRun == null || displayedRun?.optString("ownerUserId") == it.owner }?.bitmap
        if (avatar?.sheet !== sheet) {
            avatar?.stop()
            avatar = sheet?.let { RunAvatarDrawable(it) }
            val home = page == Page.HOME
            val size = dp(if (home) 63f else if (page == Page.RESULT) 32f else 46f)
            avatar?.setBounds(0, 0, size, size)
            if (home) host.setCompoundDrawables(null, avatar, null, null)
            else host.setCompoundDrawables(avatar, null, null, null)
        }
        if (!resumed || !hasWindowFocus() || !getSystemService(PowerManager::class.java).isInteractive) {
            avatar?.stop()
            return
        }
        avatar?.play(when {
            currentRun?.optString("state") == "ACTIVE" -> RunAvatarDrawable.Motion.MOVE
            page == Page.RESULT && SystemClock.uptimeMillis() < celebrateUntil -> RunAvatarDrawable.Motion.FINISH
            else -> RunAvatarDrawable.Motion.IDLE
        })
    }

    private fun renderMetrics() {
        if (page == Page.RESULT) {
            val record = summary ?: return
            val now = System.currentTimeMillis()
            status.text = record.optString("completionTitle", "러닝 완료")
            status.setTextColor(accent)
            listOf("distance", "duration", "averagePace").forEachIndexed { index, metric ->
                val value = RunMetricDisplay.value(metric, record, preferences.unit, now)
                tiles[index].text = if (index == 0) "${value.number} ${value.unit}" else "${value.label}\n${value.number}"
                tiles[index].contentDescription = "${value.label} ${value.number} ${value.unit}"
            }
            return
        }
        if (page == Page.RUN || page == Page.PHONE || page == Page.LAYOUT) {
            val now = System.currentTimeMillis()
            val record = if (page == Page.LAYOUT) previewRecord(now) else currentRun?.takeUnless { checkingRun }
            tiles.forEachIndexed { slot, view ->
                val metric = preferences.active(slot)
                val value = RunMetricDisplay.value(metric, record, preferences.unit, now)
                val pace = metric == "currentPace" || metric == "averagePace"
                val number = if (pace && value.number.count { it == ':' } == 1)
                    value.number.replace(":", "′") + "″" else value.number
                val label = when {
                    slot == 0 && page != Page.LAYOUT -> ""
                    metric == "heartRate" -> "♥ ${value.label}\n"
                    slot != 0 && (metric == "distance" || metric == "speed") -> "${value.label} ${value.unit}\n"
                    else -> value.label + "\n"
                }
                val preferredSize = when (slot) {
                    0 -> if (page == Page.LAYOUT) 26f else 35f * scale.coerceAtLeast(1f)
                    1 -> 16f * scale.coerceAtLeast(1f)
                    else -> 18f * scale.coerceAtLeast(1f)
                }
                val unitText = when {
                    slot != 0 || value.unit.isEmpty() -> ""
                    else -> " ${value.unit}"
                }
                val measuringPaint = Paint(view.paint)
                measuringPaint.textSize = android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP, preferredSize, resources.displayMetrics)
                val numberWidth = measuringPaint.measureText(number)
                measuringPaint.textSize = android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP, 10f, resources.displayMetrics)
                val unitWidth = measuringPaint.measureText(unitText)
                val estimatedWidth = resources.displayMetrics.widthPixels - content.paddingLeft - content.paddingRight
                val tileWidth = view.width.takeIf { it > 0 } ?: estimatedWidth / if (slot == 0) 1 else 3
                val available = tileWidth - view.compoundPaddingLeft - view.compoundPaddingRight - dp(2f)
                val fit = MetricLineFit.scale(numberWidth, unitWidth, available.toFloat())
                val numberSize = (preferredSize * fit).toInt().coerceAtLeast(1)
                val unitSize = (10f * fit).toInt().coerceAtLeast(1)
                val display = SpannableStringBuilder(label + number + unitText)
                if (label.isNotEmpty()) {
                    val labelFit = MetricLineFit.scale(measuringPaint.measureText(label.trim()), 0f, available.toFloat())
                    display.setSpan(textSpan(10f * labelFit), 0, label.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                    display.setSpan(ForegroundColorSpan(muted), 0, label.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                    if (metric == "heartRate") display.setSpan(ForegroundColorSpan(Color.rgb(255, 105, 111)), 0, 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                }
                val numberEnd = label.length + number.length
                display.setSpan(textSpan(numberSize.toFloat()), label.length, numberEnd, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                if (unitText.isNotEmpty()) {
                    display.setSpan(textSpan(unitSize.toFloat()), numberEnd, display.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                    display.setSpan(ForegroundColorSpan(muted), numberEnd, display.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                }
                view.maxLines = if (label.isEmpty()) 1 else 2
                view.text = display
                view.contentDescription = "${value.label} ${value.number} ${value.unit}" + if (page == Page.LAYOUT) " 설정" else " 다음 지표로 전환"
            }
        }
        if (page == Page.RUN || page == Page.PHONE) {
            val run = currentRun
            val state = if (checkingRun) "RECOVERING" else run?.optString("state")
            val paused = state == "PAUSED" || state == "INTERRUPTED"
            val busy = run == null || state != "RECOVERING" && run.optBoolean("requestPending")
            primary?.apply {
                text = if (paused) "▶" else if (state == "ACTIVE") "Ⅱ" else "↻"
                contentDescription = when (state) { "PAUSED", "INTERRUPTED" -> "계속 달리기"; "ACTIVE" -> "일시 정지"; else -> "기록 복구" }
                isEnabled = !busy && state != null && state != "STARTING" && state != "TRANSITION"
            }
            end?.isEnabled = !busy && (state == "ACTIVE" || paused)
            if (end?.isEnabled != true) cancelHold()
            val label = if (run == null && displayedRun != null) "원래 계정으로 로그인" else when (state) {
                "RECOVERING" -> if (!hasActivityPermission()) "신체 활동 권한 필요" else "운동 상태 확인 중"
                "INTERRUPTED" -> "이어 달리기"
                "PAUSED" -> "일시정지"
                "ACTIVE" -> if (currentRun?.optBoolean("gpsEnabled") == false) "GPS 없음" else RunDisplayPreferences.labels[preferences.active(0)]
                else -> "운동 상태 확인 중"
            }
            val color = if (state == "ACTIVE") accent else Color.rgb(255, 188, 72)
            status.text = SpannableStringBuilder("●  $label").apply {
                setSpan(ForegroundColorSpan(color), 0, 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            }
            status.setTextColor(if (paused) color else muted)
            status.visibility = View.VISIBLE
        } else if (page == Page.HOME) {
            status.text = if (startRequested && !hasActivityPermission()) "설정에서 신체 활동 권한을 허용해 주세요"
                else store.read("status")?.takeUnless { it.has("completedSessionId") }?.optString("message") ?: ""
            status.visibility = if (status.text.isEmpty()) View.GONE else View.VISIBLE
        }
    }
    private fun previewRecord(now: Long) = JSONObject().put("state", "ACTIVE").put("distance", 4280)
        .put("durationMs", 1404000).put("checkpointTime", now).put("speed", 1000.0 / 528)
        .put("speedAvailable", true).put("speedSampleEpochMs", now).put("heartRateLatest", 148)
        .put("heartRateAvailable", true).put("heartRateSampleEpochMs", now).put("cadenceLatest", 172)
        .put("cadenceAvailable", true).put("cadenceSampleEpochMs", now).put("calorie", 284)
    private fun textSpan(size: Float) = AbsoluteSizeSpan(android.util.TypedValue.applyDimension(
        android.util.TypedValue.COMPLEX_UNIT_SP, size, resources.displayMetrics).toInt())
    private fun text(label: String, size: Float, color: Int) = TextView(this).apply {
        text = label; textSize = size; setTextColor(color); gravity = Gravity.CENTER
        typeface = Typeface.create("sans-serif", Typeface.NORMAL); includeFontPadding = false
    }
    private fun button(label: String, green: Boolean, action: () -> Unit) = Button(this).apply {
        text = label; textSize = 14f; isAllCaps = false; minHeight = dp(48f); minimumHeight = dp(48f)
        setPadding(dp(8f), 0, dp(8f), 0); setTextColor(if (green) dark else white)
        typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        background = rounded(if (green) accent else surface)
        setOnClickListener { action() }
    }
    private fun rounded(fill: Int, stroke: Int? = null) = GradientDrawable().apply {
        setColor(fill); cornerRadius = dp(16f).toFloat(); stroke?.let { setStroke(dp(1f), it) }
    }
    private fun capsule(fill: Int) = rounded(fill).apply { cornerRadius = dp(24f).toFloat() }
    private fun Button.fitControlLabel(maxSp: Int) {
        maxLines = 1
        setPadding(dp(4f), 0, dp(4f), 0)
        setAutoSizeTextTypeUniformWithConfiguration(10, maxSp, 1, android.util.TypedValue.COMPLEX_UNIT_SP)
    }
    private fun params(height: Int) = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(height.toFloat()))
    private fun dp(value: Float) = (value * resources.displayMetrics.density).toInt()
    private fun hasActivityPermission() = checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED
    private fun permissionRow(title: String, vararg permissions: String) {
        val granted = checkSelfPermission(permissions.first()) == PackageManager.PERMISSION_GRANTED
        row(title, if (granted) "허용됨" else "허용") {
            if (!granted) requestPermissions(permissions, 8)
        }
    }
    private fun requestStart() {
        if (!resumed || page != Page.HOME || countdown != null || isFinishing) return
        if ((store.read("owner")?.optLong("ownerUserId", 0L) ?: 0L) <= 0L) {
            Toast.makeText(this, "휴대폰에서 로그인하고 워치를 연결해 주세요", Toast.LENGTH_SHORT).show()
            return
        }
        startRequested = true
        if (hasActivityPermission()) startWithPermissions()
        else {
            primary?.isEnabled = false
            requestPermissions(arrayOf(Manifest.permission.ACTIVITY_RECOGNITION), 7)
        }
    }
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 7 && page == Page.HOME) startWithPermissions()
        if (requestCode == 8 && page == Page.SETTINGS) show(Page.SETTINGS)
        if (requestCode == 9 && page == Page.RUN && currentRun != null && hasActivityPermission()) send("RECOVER")
    }
    private fun startWithPermissions() {
        if (countdown != null || isFinishing) return
        primary?.isEnabled = true
        if (!hasActivityPermission()) { renderMetrics(); return }
        startRequested = false
        val owner = store.read("owner")?.optString("ownerUserId") ?: return
        val now = SystemClock.elapsedRealtime()
        if (WatchDataService.remote.current(now) != null || WatchDataService.phoneActive(owner)) return
        if (!RunService.local.request(owner, now)) return
        RunService.onReady = ::showCountdown
        send("LOCAL_PREPARE")
    }
    private fun showCountdown(owner: String) {
        if (!resumed || isFinishing || page != Page.HOME) { RunService.leaveHome(); return }
        avatar?.stop()
        avatarHost = null
        val view = RunCountdownView(this, accent) {
            refreshRecord()
            if (countdown != null) {
                if (resumed && hasWindowFocus() && !isFinishing && hasActivityPermission() &&
                    owner == store.read("owner")?.optString("ownerUserId") && RunService.local.commit(owner)) {
                    show(Page.RUN)
                    send("START")
                } else show(Page.HOME)
            }
        }
        countdown = view
        setContentView(view)
    }
    private fun send(action: String) {
        if (page == Page.RUN && displayedRun != null && !hasActivityPermission()) {
            requestPermissions(arrayOf(Manifest.permission.ACTIVITY_RECOGNITION), 9)
            return
        }
        if (page == Page.PHONE && action in setOf("PAUSE", "RESUME", "END")) {
            val phone = summary ?: return
            WatchDataService.send(this, JSONObject().put("state", "control")
                .put("ownerUserId", phone.getString("ownerUserId")).put("sessionId", phone.getString("sessionId"))
                .put("action", if (action == "END") "stop" else action.lowercase())) { sent ->
                if (!sent) Toast.makeText(this, "휴대폰 연결을 확인하세요", Toast.LENGTH_SHORT).show()
            }
            return
        }
        try {
            val command = Intent(this, RunService::class.java).setAction(action)
            if (action in setOf("PAUSE", "RESUME", "END")) command.putExtra("sessionId", currentRun?.optString("sessionId"))
            startForegroundService(command)
        }
        catch (_: Exception) {
            if (action == "LOCAL_PREPARE" || action == "START") {
                val passive = !RunService.local.requested && !RunService.local.committing
                RunService.local.reset()
                RunService.leaveHome()
                if (passive) return
            }
            if (action == "START" && page == Page.RUN) show(Page.HOME)
            status.text = "앱 권한을 확인해 주세요"; status.visibility = View.VISIBLE
        }
    }
    private class SlotPreview(context: android.content.Context, private val selected: Int,
                              private val accent: Int, private val muted: Int) : View(context) {
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        init {
            importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
            contentDescription = "${selected + 1}번째 지표 칸 선택"
        }
        override fun onDraw(canvas: Canvas) {
            val w = width.toFloat(); val h = height.toFloat(); val gap = w / 16
            for (index in 0..3) {
                val left = if (index == 0) 0f else (index - 1) * w / 3
                val top = if (index == 0) 0f else h / 2
                val right = if (index == 0) w else index * w / 3
                paint.color = if (index == selected) accent else muted
                paint.style = if (index == selected) Paint.Style.FILL else Paint.Style.STROKE
                paint.strokeWidth = resources.displayMetrics.density
                canvas.drawRoundRect(left + gap, top + gap, right - gap, top + h / 2 - gap, gap / 2, gap / 2, paint)
            }
        }
    }
}
