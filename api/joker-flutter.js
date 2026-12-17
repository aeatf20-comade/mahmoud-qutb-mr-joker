// ============================================================================
// 📱 API Route: GET / POST /api/joker-flutter
// أداة البناء الفوري لتطبيق الموبايل Flutter (build_flutter_app_now)
// + محرك إثبات العمل الحي على الهارد ديسك (Real-Time Proof-of-Work Monitor)
// + فتح المجلد أو ملف الـ APK مباشرة في Windows Explorer
// 🔒 حماية صارمة: لا يلمس api/joker-voice.js نهائياً
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { applyStrictCors, requireLocalExecutionEnv, requireAdminSecret, isWorkspacePathAllowed } from "./_guard.js";

const WEB_ROOT = process.env.LOCAL_WORKSPACE_PATH || process.cwd();
const DEFAULT_FLUTTER_DIR = process.env.LOCAL_MOBILE_PATH || path.resolve(WEB_ROOT, "..", "mr-joker-mobile");
const DESKTOP_APK_COPY = path.resolve(WEB_ROOT, "..", "Mr-Joker-App.apk");
const POW_STATE_PATH = path.join(WEB_ROOT, "uploads", "proof-of-work-state.json");

function getFlutterEnv() {
  const javaHome = process.env.JAVA_HOME || (fs.existsSync("C:\\Program Files\\Android\\Android Studio\\jbr") ? "C:\\Program Files\\Android\\Android Studio\\jbr" : "");
  const androidHome = process.env.ANDROID_HOME || path.join(process.env.LOCALAPPDATA || "C:\\Users\\Hp\\AppData\\Local", "Android", "Sdk");
  const extraPaths = [
    "C:\\flutter\\bin",
    "C:\\src\\flutter\\bin",
    javaHome ? path.join(javaHome, "bin") : "",
    path.join(androidHome, "platform-tools"),
  ].filter((p) => p && fs.existsSync(p));
  return {
    ...process.env,
    ...(javaHome ? { JAVA_HOME: javaHome } : {}),
    ...(fs.existsSync(androidHome) ? { ANDROID_HOME: androidHome } : {}),
    PATH: `${extraPaths.join(";")};${process.env.PATH || ""}`,
  };
}

function resolveFlutterExe() {
  for (const p of ["C:\\flutter\\bin\\flutter.bat", "C:\\src\\flutter\\bin\\flutter.bat"]) {
    if (fs.existsSync(p)) return p;
  }
  return "flutter";
}

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

function formatBytes(bytes) {
  const b = Number(bytes || 0);
  if (b < 1024) return `${b} B`;
  return `${(b / 1024).toFixed(2)} KB`;
}

function verifyFilesOnDisk(filePaths) {
  const verified = [];
  for (const fp of filePaths || []) {
    try {
      if (fp && fs.existsSync(fp)) {
        const st = fs.statSync(fp);
        if (st.isFile()) {
          verified.push({
            fullPath: fp,
            fileName: path.basename(fp),
            bytes: st.size,
            sizeLabel: formatBytes(st.size),
            mtime: st.mtime.toISOString(),
            exists: true,
          });
        }
      }
    } catch (_) {}
  }
  return verified;
}

function savePowState(state) {
  try {
    ensureDir(path.dirname(POW_STATE_PATH));
    fs.writeFileSync(POW_STATE_PATH, JSON.stringify(state, null, 2), "utf8");
  } catch (_) {}
}

function loadPowState() {
  try {
    if (fs.existsSync(POW_STATE_PATH)) {
      const st = JSON.parse(fs.readFileSync(POW_STATE_PATH, "utf8"));
      st.files = verifyFilesOnDisk((st.files || []).map((f) => f.fullPath || f));
      if (st.apkPath && !fs.existsSync(st.apkPath)) st.apkPath = "";
      return st;
    }
  } catch (_) {}
  // فحص تلقائي لو المجلد موجود بالفعل على الجهاز
  const defaults = [
    path.join(DEFAULT_FLUTTER_DIR, "pubspec.yaml"),
    path.join(DEFAULT_FLUTTER_DIR, "lib", "main.dart"),
    path.join(DEFAULT_FLUTTER_DIR, "lib", "screens", "neural_core_hud.dart"),
    path.join(DEFAULT_FLUTTER_DIR, "lib", "services", "supabase_crm_service.dart"),
  ];
  const existing = verifyFilesOnDisk(defaults);
  const apkCandidate = path.join(DEFAULT_FLUTTER_DIR, "build", "app", "outputs", "flutter-apk", "app-release.apk");
  return {
    status: "idle",
    statusLabel: "خامل",
    projectDir: DEFAULT_FLUTTER_DIR,
    files: existing,
    apkPath: fs.existsSync(apkCandidate) ? apkCandidate : "",
    terminalLogs: existing.length ? [`> تم رصد ${existing.length} ملفات حقيقية موجودة على الهارد في ${DEFAULT_FLUTTER_DIR}`] : ["> جاهز للتنفيذ الفوري على الهارد ديسك."],
    updatedAt: new Date().toISOString(),
  };
}

function buildFlutterProjectFiles(appTitle = "MR. JOKER AI") {
  const pubspec = `name: mr_joker_mobile
description: "${appTitle} — Futuristic Neural Core HUD & Mahmoud Qutb Live CRM Mobile App"
publish_to: "none"
version: 1.0.0+1

environment:
  sdk: ">=3.2.0 <4.0.0"

dependencies:
  flutter:
    sdk: flutter
  http: ^1.2.2

dev_dependencies:
  flutter_test:
    sdk: flutter
  flutter_lints: ^4.0.0

flutter:
  uses-material-design: true
`;

  const mainDart = `import 'package:flutter/material.dart';
import 'screens/neural_core_hud.dart';

void main() {
  runApp(const MrJokerMobileApp());
}

class MrJokerMobileApp extends StatelessWidget {
  const MrJokerMobileApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'MR. JOKER AI',
      debugShowCheckedModeBanner: false,
      theme: ThemeData.dark().copyWith(
        scaffoldBackgroundColor: const Color(0xFF040814),
        colorScheme: const ColorScheme.dark(
          primary: Color(0xFF22D3EE),
          secondary: Color(0xFFA855F7),
          surface: Color(0xFF0B1328),
        ),
      ),
      home: const Directionality(
        textDirection: TextDirection.rtl,
        child: NeuralCoreHudScreen(),
      ),
    );
  }
}
`;

  const hudDart = `import 'package:flutter/material.dart';
import '../services/supabase_crm_service.dart';

class NeuralCoreHudScreen extends StatefulWidget {
  const NeuralCoreHudScreen({super.key});

  @override
  State<NeuralCoreHudScreen> createState() => _NeuralCoreHudScreenState();
}

class _NeuralCoreHudScreenState extends State<NeuralCoreHudScreen>
    with SingleTickerProviderStateMixin {
  final SupabaseCrmService _crm = SupabaseCrmService();
  late final AnimationController _pulseCtrl;
  bool _loading = true;
  int _leadsCount = 0;
  int _projectsCount = 0;
  String _statusText = 'متصل بنظام المهندس محمود قطب — جاهز للتنفيذ الفوري';
  List<Map<String, dynamic>> _latestLeads = [];

  @override
  void initState() {
    super.initState();
    _pulseCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1800),
    )..repeat(reverse: true);
    _refreshLiveCrm();
  }

  Future<void> _refreshLiveCrm() async {
    setState(() => _loading = true);
    try {
      final leads = await _crm.fetchLatestLeads(limit: 20);
      final projects = await _crm.fetchLatestProjects(limit: 20);
      if (!mounted) return;
      setState(() {
        _leadsCount = leads.length;
        _projectsCount = projects.length;
        _latestLeads = leads.take(5).toList();
        _statusText = 'مزامنة حية ناجحة مع Supabase • \${leads.length} عميل • \${projects.length} مشروع';
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _statusText = 'وضع الأوفلاين المحلي — تأكد من الاتصال بـ Supabase';
        _loading = false;
      });
    }
  }

  @override
  void dispose() {
    _pulseCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: const Color(0xFF070F24),
        elevation: 0,
        title: const Row(
          children: [
            Icon(Icons.auto_awesome, color: Color(0xFF22D3EE)),
            SizedBox(width: 8),
            Text(
              'MR. JOKER — Neural Core HUD',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
            ),
          ],
        ),
        actions: [
          IconButton(
            onPressed: _refreshLiveCrm,
            icon: const Icon(Icons.refresh, color: Color(0xFF22D3EE)),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refreshLiveCrm,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // Futuristic Neural Core Orb Card
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(24),
                gradient: const LinearGradient(
                  colors: [Color(0xFF0E1B3D), Color(0xFF090F22)],
                  begin: Alignment.topRight,
                  end: Alignment.bottomLeft,
                ),
                border: Border.all(color: const Color(0x6622D3EE), width: 1.4),
              ),
              child: Column(
                children: [
                  AnimatedBuilder(
                    animation: _pulseCtrl,
                    builder: (_, __) {
                      final glow = 12.0 + (_pulseCtrl.value * 18.0);
                      return Container(
                        width: 112,
                        height: 112,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          gradient: const RadialGradient(
                            colors: [Color(0xFF22D3EE), Color(0xFF7C3AED), Color(0xFF040814)],
                          ),
                          boxShadow: [
                            BoxShadow(
                              color: const Color(0x8822D3EE),
                              blurRadius: glow,
                              spreadRadius: 2,
                            ),
                          ],
                        ),
                        child: const Icon(Icons.mic, size: 44, color: Colors.white),
                      );
                    },
                  ),
                  const SizedBox(height: 14),
                  const Text(
                    'مستر جوكر — النواة العصبية الحية',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Colors.white),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    _statusText,
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontSize: 12, color: Color(0xFF94A3B8)),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            // Live KPI Strip
            Row(
              children: [
                Expanded(child: _kpiCard('العملاء المحتملين', '\$_leadsCount', const Color(0xFF22D3EE))),
                const SizedBox(width: 12),
                Expanded(child: _kpiCard('المشاريع النشطة', '\$_projectsCount', const Color(0xFFA855F7))),
              ],
            ),
            const SizedBox(height: 18),
            const Text(
              'أحدث العملاء من Supabase CRM',
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Color(0xFF67E8F9)),
            ),
            const SizedBox(height: 8),
            if (_loading)
              const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator()))
            else if (_latestLeads.isEmpty)
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: const Color(0xFF0B1328),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: Colors.white12),
                ),
                child: const Text('لا يوجد عملاء مسجلون حالياً — السيستم جاهز لأول عميل.', style: TextStyle(color: Colors.white70)),
              )
            else
              ..._latestLeads.map(
                (lead) => Card(
                  color: const Color(0xFF0B1328),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  child: ListTile(
                    leading: const CircleAvatar(
                      backgroundColor: Color(0x3322D3EE),
                      child: Icon(Icons.person, color: Color(0xFF22D3EE)),
                    ),
                    title: Text(lead['full_name']?.toString() ?? 'عميل جديد'),
                    subtitle: Text(lead['service_type']?.toString() ?? 'نظام مخصص'),
                    trailing: Text(
                      lead['status']?.toString() ?? 'new',
                      style: const TextStyle(color: Color(0xFF86EFAC), fontWeight: FontWeight.bold),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _kpiCard(String label, String val, Color accent) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFF0B1328),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: accent.withOpacity(0.45)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: const TextStyle(fontSize: 12, color: Color(0xFF94A3B8))),
          const SizedBox(height: 6),
          Text(val, style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold, color: accent)),
        ],
      ),
    );
  }
}
`;

  const serviceDart = `import 'dart:convert';
import 'package:http/http.dart' as http;

class SupabaseCrmService {
  static const String supabaseUrl = 'https://cdtmqkaxjoslteoodoou.supabase.co';
  static const String anonKey =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY';

  Map<String, String> get _headers => {
        'apikey': anonKey,
        'Authorization': 'Bearer \$anonKey',
        'Content-Type': 'application/json',
      };

  Future<List<Map<String, dynamic>>> fetchLatestLeads({int limit = 20}) async {
    final uri = Uri.parse('\$supabaseUrl/rest/v1/leads?select=*&order=created_at.desc&limit=\$limit');
    final res = await http.get(uri, headers: _headers).timeout(const Duration(seconds: 10));
    if (res.statusCode >= 200 && res.statusCode < 300) {
      final decoded = jsonDecode(res.body);
      if (decoded is List) return decoded.cast<Map<String, dynamic>>();
    }
    return [];
  }

  Future<List<Map<String, dynamic>>> fetchLatestProjects({int limit = 20}) async {
    final uri = Uri.parse('\$supabaseUrl/rest/v1/projects?select=*&order=created_at.desc&limit=\$limit');
    final res = await http.get(uri, headers: _headers).timeout(const Duration(seconds: 10));
    if (res.statusCode >= 200 && res.statusCode < 300) {
      final decoded = jsonDecode(res.body);
      if (decoded is List) return decoded.cast<Map<String, dynamic>>();
    }
    return [];
  }
}
`;

  return [
    { rel: "pubspec.yaml", content: pubspec },
    { rel: path.join("lib", "main.dart"), content: mainDart },
    { rel: path.join("lib", "screens", "neural_core_hud.dart"), content: hudDart },
    { rel: path.join("lib", "services", "supabase_crm_service.dart"), content: serviceDart },
  ];
}

function resolveSafeExec(cmd, args) {
  const cleanCmd = String(cmd || "").replace(/^"|"$/g, "");
  if (process.platform === "win32" && /\.(bat|cmd)$/i.test(cleanCmd)) {
    return { bin: process.env.ComSpec || "cmd.exe", execArgs: ["/d", "/c", cleanCmd, ...args] };
  }
  return { bin: cleanCmd, execArgs: args };
}

function runShellStep(cmd, args, cwd, onLine) {
  return new Promise((resolve) => {
    const { bin, execArgs } = resolveSafeExec(cmd, args);
    const child = spawn(bin, execArgs, { cwd, shell: false, env: getFlutterEnv() });
    child.stdout.on("data", (d) => {
      for (const l of String(d).split(/\r?\n/)) {
        if (l.trim()) onLine(l.trim(), "stdout");
      }
    });
    child.stderr.on("data", (d) => {
      for (const l of String(d).split(/\r?\n/)) {
        if (l.trim()) onLine(l.trim(), "stderr");
      }
    });
    child.on("error", (err) => {
      onLine(`[ERROR] ${err.message}`, "stderr");
      resolve({ code: 1 });
    });
    child.on("close", (code) => resolve({ code: code ?? 1 }));
  });
}

function sseSend(res, event, data) {
  try {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  } catch (_) {}
}

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "GET, POST, OPTIONS");
  if (cors.handled) return;
  if (!requireLocalExecutionEnv(res)) return;
  if (!requireAdminSecret(req, res)) return;

  try {
    if (req.method === "GET") {
      return res.status(200).json({ ok: true, ...loadPowState() });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const action = String(body.action || "build_flutter_app_now").trim();

    if (action === "open_explorer") {
      const target = String(body.targetPath || DEFAULT_FLUTTER_DIR).trim();
      const safeTarget = (target && isWorkspacePathAllowed(target) && fs.existsSync(target)) ? path.resolve(target) : DEFAULT_FLUTTER_DIR;
      if (!fs.existsSync(safeTarget)) ensureDir(safeTarget);
      const isFile = fs.statSync(safeTarget).isFile();
      const args = isFile ? [`/select,${safeTarget}`] : [safeTarget];
      spawn("explorer.exe", args, { shell: false, detached: true, stdio: "ignore" }).unref();
      return res.status(200).json({ ok: true, opened: safeTarget });
    }

    if (action === "build_flutter_app_now") {
      const useSse = body.stream === true;
      const requestedDir = String(body.targetDir || DEFAULT_FLUTTER_DIR).trim();
      if (requestedDir !== DEFAULT_FLUTTER_DIR && !isWorkspacePathAllowed(requestedDir)) {
        return res.status(403).json({ ok: false, error: "Target Flutter directory is outside allowed workspace roots." });
      }
      const projectDir = path.resolve(requestedDir);
      const appTitle = String(body.appTitle || "MR. JOKER AI").trim();
      const logs = [];

      if (useSse) {
        res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        if (typeof res.flushHeaders === "function") res.flushHeaders();
      }

      const emit = (status, statusLabel, line, extra = {}) => {
        if (line) logs.push(line);
        const state = {
          status,
          statusLabel,
          projectDir,
          files: extra.files || [],
          apkPath: extra.apkPath || "",
          terminalLogs: logs.slice(-80),
          updatedAt: new Date().toISOString(),
        };
        savePowState(state);
        if (useSse) {
          sseSend(res, "pow", { ...state, lastLine: line || "" });
        }
      };

      emit("writing", "يكتب كود الآن ✍️", `> [build_flutter_app_now] إنشاء مجلد مشروع Flutter الحقيقي: ${projectDir}`);
      ensureDir(projectDir);

      const fileSpecs = buildFlutterProjectFiles(appTitle);
      const writtenPaths = [];
      const hasMasterController = fs.existsSync(path.join(projectDir, "lib", "screens", "remote_controller_tab.dart"));

      if (hasMasterController) {
        // الحفاظ على شاشات MR. JOKER Remote Master Controller الكاملة وعدم الكتابة فوقها بقالب أولي
        const masterPaths = [
          path.join(projectDir, "pubspec.yaml"),
          path.join(projectDir, "lib", "main.dart"),
          path.join(projectDir, "lib", "screens", "remote_controller_tab.dart"),
          path.join(projectDir, "lib", "screens", "crm_formulas_tab.dart"),
          path.join(projectDir, "lib", "screens", "sites_controller_tab.dart"),
          path.join(projectDir, "lib", "services", "supabase_crm_service.dart"),
        ];
        for (const mp of masterPaths) {
          if (fs.existsSync(mp)) {
            writtenPaths.push(mp);
            const sz = fs.statSync(mp).size;
            emit("writing", "يتحقق من ملفات Flutter Master Controller ✍️", `✅ [VERIFIED ON DISK] ${mp} (${formatBytes(sz)})`, { files: verifyFilesOnDisk(writtenPaths) });
          }
        }
      } else {
        for (const spec of fileSpecs) {
          const fullPath = path.join(projectDir, spec.rel);
          ensureDir(path.dirname(fullPath));
          fs.writeFileSync(fullPath, spec.content, "utf8");
          if (fs.existsSync(fullPath)) {
            writtenPaths.push(fullPath);
            const verifiedNow = verifyFilesOnDisk(writtenPaths);
            const sz = fs.statSync(fullPath).size;
            emit("writing", "يكتب كود الآن ✍️", `✅ [WRITTEN & VERIFIED] ${fullPath} (${formatBytes(sz)})`, { files: verifiedNow });
          }
        }
      }

      const verifiedFiles = verifyFilesOnDisk(writtenPaths);
      emit("verifying", "يفحص البناء 🧪", `> التحقق من توفر Flutter SDK على الجهاز لتشغيل flutter pub get && flutter build apk --release...`, { files: verifiedFiles });

      let hasFlutter = false;
      const flutterBin = resolveFlutterExe();
      const flutterEnv = getFlutterEnv();
      try {
        const { bin, execArgs } = resolveSafeExec(flutterBin, ["--version"]);
        const ver = execFileSync(bin, execArgs, { stdio: "pipe", timeout: 20000, env: flutterEnv, shell: false }).toString("utf8").split("\n")[0];
        hasFlutter = true;
        emit("verifying", "يفحص البناء 🧪", `✅ تم رصد Flutter SDK (${flutterBin}): ${ver.trim()}`, { files: verifiedFiles });
      } catch (_) {
        hasFlutter = false;
        emit(
          "verifying",
          "تم إنشاء ملفات Flutter بنجاح ⚠️ (Flutter SDK غير مثبت في PATH)",
          `⚠️ أمر flutter غير مثبت حالياً في PATH على الويندوز — تم كتابة والتحقق من جميع ملفات Dart و pubspec.yaml فعلياً على الهارد ديسك في: ${projectDir}`,
          { files: verifiedFiles }
        );
      }

      let apkPath = "";
      if (hasFlutter) {
        if (!fs.existsSync(path.join(projectDir, "android"))) {
          emit("verifying", "تجهيز مشروع Android...", `> flutter create . --org com.mahmoudqutb --project-name mr_joker_mobile --platforms android`, { files: verifiedFiles });
          await runShellStep(flutterBin, ["create", ".", "--org", "com.mahmoudqutb", "--project-name", "mr_joker_mobile", "--platforms", "android"], projectDir, (l) => {
            emit("verifying", "تجهيز مشروع Android...", l, { files: verifiedFiles });
          });
          // إعادة كتابة ملفاتنا المخصصة لضمان عدم استبدالها بقالب افتراضي
          for (const spec of fileSpecs) {
            const fp = path.join(projectDir, spec.rel);
            fs.writeFileSync(fp, spec.content, "utf8");
          }
        }

        emit("verifying", "يفحص البناء (flutter pub get) 🧪", `> flutter pub get`, { files: verifiedFiles });
        await runShellStep(flutterBin, ["pub", "get"], projectDir, (l) => {
          emit("verifying", "يفحص البناء (flutter pub get) 🧪", l, { files: verifiedFiles });
        });

        emit("building_apk", "يبني APK الآن 📦", `> flutter build apk --release`, { files: verifiedFiles });
        await runShellStep(flutterBin, ["build", "apk", "--release"], projectDir, (l) => {
          emit("building_apk", "يبني APK الآن 📦", l, { files: verifiedFiles });
        });

        const candidate = path.join(projectDir, "build", "app", "outputs", "flutter-apk", "app-release.apk");
        if (fs.existsSync(candidate)) {
          apkPath = candidate;
          writtenPaths.push(candidate);
          try {
            fs.copyFileSync(candidate, DESKTOP_APK_COPY);
            if (fs.existsSync(DESKTOP_APK_COPY)) writtenPaths.push(DESKTOP_APK_COPY);
          } catch (_) {}
        }
      }

      const finalFiles = verifyFilesOnDisk(writtenPaths);
      const finalLabel = apkPath ? "اكتمل بناء APK بنجاح ✅" : (hasFlutter ? "اكتملت الملفات (راجع سجل البناء)" : "تم إنشاء ملفات مشروع Flutter على الهارد ✅");
      emit("done", finalLabel, apkPath ? `🎉 [APK READY] ${apkPath}` : `📂 [FILES READY] ${projectDir} (${finalFiles.length} ملفات موثّقة عبر fs.existsSync)`, {
        files: finalFiles,
        apkPath,
      });

      const finalPayload = {
        ok: true,
        projectDir,
        filesCount: finalFiles.length,
        files: finalFiles,
        apkPath,
        hasFlutter,
        terminalLogs: logs,
      };
      if (useSse) {
        sseSend(res, "done", finalPayload);
        return res.end();
      }
      return res.status(200).json(finalPayload);
    }

    return res.status(400).json({ ok: false, error: `Unknown action: ${action}` });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Flutter builder error" });
  }
}
