import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Pressable, Share, StyleSheet, Switch, Text, TextInput, useColorScheme, View, ScrollView } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from "expo-audio";
import { File } from "expo-file-system";
import { requireOptionalNativeModule } from "expo";
import { api, apiOrigin, payload, RequestError, restore, signIn, signOut } from "./api";

type Transcript = { id: string | null; raw: string; formatted: string; created_at: string };
type Profile = { name: string; email: string };
type Word = { id: string; trigger: string; replacement: string };
type Capability = { ready: boolean; max_seconds: number; languages: Record<string, string> };
type Page = "Home" | "Dictation" | "History" | "Dictionary" | "Settings";
type RecordState = "Idle" | "Listening" | "Recording" | "Processing" | "Completed" | "Cancelled";
const pages: Page[] = ["Home", "Dictation", "History", "Dictionary", "Settings"];
const keyboard = requireOptionalNativeModule<{ prepare: (text: string) => Promise<void> }>("VoiceFlowKeyboard");

const errorText = (error: unknown) => error instanceof Error ? error.message : "The request failed.";

function useTheme() {
  const dark = useColorScheme() === "dark";
  return dark ? { bg: "#16121e", panel: "#21182f", text: "#f9f4ff", soft: "#d1c3e0", line: "#443055", purple: "#8250e8" }
    : { bg: "#faf9f6", panel: "#fff", text: "#21182f", soft: "#62536f", line: "#e6ddeb", purple: "#743be7" };
}

function Button({ title, onPress, outline = false, disabled = false }: {
  title: string; onPress: () => void; outline?: boolean; disabled?: boolean;
}) {
  const colors = useTheme();
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, { backgroundColor: outline ? colors.panel : colors.purple, borderColor: colors.line,
      opacity: pressed || disabled ? .55 : 1 }]}>
    <Text style={[styles.buttonText, { color: outline ? colors.text : "#fff" }]}>{title}</Text>
  </Pressable>;
}

function Input({ label, value, onChange, secure = false, email = false, multiline = false }: {
  label: string; value: string; onChange: (text: string) => void; secure?: boolean; email?: boolean; multiline?: boolean;
}) {
  const colors = useTheme();
  return <View style={styles.field}><Text style={{ color: colors.text }}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} secureTextEntry={secure}
      keyboardType={email ? "email-address" : "default"} autoCapitalize={email || secure ? "none" : "sentences"}
      autoCorrect={!email && !secure} multiline={multiline} maxLength={multiline ? 30000 : secure ? 256 : 254}
      style={[styles.input, { borderColor: colors.line, backgroundColor: colors.panel, color: colors.text }]} />
  </View>;
}

function Heading({ children }: { children: ReactNode }) {
  const colors = useTheme();
  return <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{children}</Text>;
}
function Copy({ children }: { children: ReactNode }) {
  const colors = useTheme();
  return <Text style={[styles.copy, { color: colors.soft }]}>{children}</Text>;
}

function Studio() {
  const colors = useTheme();
  const [capability, setCapability] = useState<Capability | null>(null);
  const [state, setState] = useState<RecordState>("Idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<Transcript>();
  const [value, setValue] = useState("");
  const [raw, setRaw] = useState(false);
  const [language, setLanguage] = useState("auto");
  const [style, setStyle] = useState("smart");
  const active = useRef(false);
  const pending = useRef(false);
  const isForeground = useRef(true);
  const operation = useRef<AbortController | null>(null);
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const meter = useAudioRecorderState(recorder, 180);

  function deleteFile(uri: string | null) {
    if (!uri) return;
    try { const file = new File(uri); if (file.exists) file.delete(); } catch { /* OS retains ownership of cache cleanup. */ }
  }

  async function release() {
    if (!active.current) return;
    active.current = false;
    try { await recorder.stop(); } catch { /* Recorder may have already stopped. */ }
    finally {
      deleteFile(recorder.uri);
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    }
  }

  useEffect(() => {
    let mounted = true;
    api<Capability>("/dictation/capabilities").then(info => { if (mounted) setCapability(info); })
      .catch(problem => { if (mounted) setError(errorText(problem)); });
    const listener = AppState.addEventListener("change", status => {
      isForeground.current = status === "active";
      if (status !== "active" && active.current) {
        operation.current?.abort();
        setState("Cancelled");
        void release();
      }
    });
    return () => {
      mounted = false;
      isForeground.current = false;
      listener.remove();
      operation.current?.abort();
      void release();
    };
  }, [recorder]);

  useEffect(() => {
    if (active.current && state === "Recording" && capability && meter.durationMillis >= (capability.max_seconds - .5) * 1000) {
      void complete();
    }
  }, [meter.durationMillis, state, capability]);

  async function start() {
    if (pending.current || active.current) return;
    pending.current = true;
    setError("");
    setNotice("");
    setState("Listening");
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) throw new Error("Allow microphone access in device settings.");
      if (!isForeground.current) { setState("Cancelled"); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      active.current = true;
      if (!isForeground.current) { await release(); return; }
      recorder.record();
      setState("Recording");
    } catch (problem) {
      await release();
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      setState("Idle");
      setError(errorText(problem));
    } finally { pending.current = false; }
  }

  async function complete() {
    if (!active.current || pending.current) return;
    pending.current = true;
    active.current = false;
    const controller = new AbortController();
    operation.current = controller;
    setState("Processing");
    let uri: string | null = null;
    try {
      await recorder.stop();
      uri = recorder.uri;
      if (!uri) throw new Error("The microphone returned an empty recording.");
      const data = new FormData();
      data.append("audio", new File(uri), "recording.m4a");
      data.append("language", language);
      data.append("style", style);
      const transcript = await api<Transcript>("/dictation/upload", { method: "POST", body: data, signal: controller.signal });
      if (!controller.signal.aborted) {
        setResult(transcript);
        setValue(transcript.formatted);
        setRaw(false);
        setState("Completed");
      }
    } catch (problem) {
      if (!controller.signal.aborted) {
        setState("Idle");
        setError(errorText(problem));
      }
    } finally {
      deleteFile(uri || recorder.uri);
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      pending.current = false;
      if (operation.current === controller) operation.current = null;
    }
  }

  async function transfer() {
    try {
      await keyboard?.prepare(value);
      setNotice("Text is ready in the VoiceFlow keyboard for the next five minutes.");
    } catch (problem) { setError(errorText(problem)); }
  }

  const busy = state === "Recording" || state === "Processing" || state === "Listening";
  const stylesList = [["smart", "Smart"], ["raw", "Raw"], ["professional", "Professional"], ["developer", "Developer"]];
  const languageLabels = Object.entries(capability?.languages || { auto: "Automatic" });
  const selected = languageLabels.findIndex(([id]) => id === language);
  return <>
    <Heading>Dictation</Heading>
    <View style={[styles.panel, { backgroundColor: colors.panel, borderColor: colors.line }]}>
      <Text accessibilityLiveRegion="polite" style={{ fontWeight: "700", color: state === "Recording" ? "#df466d" : colors.text }}>
        {state === "Recording" ? `● Recording · ${Math.floor(meter.durationMillis / 1000)} sec` : state}
      </Text>
      {state === "Recording" && <View accessible accessibilityLabel="Microphone level" style={[styles.level, { borderColor: colors.line }]}>
        <View style={{ width: `${Math.max(2, Math.min(100, Math.round((60 + (meter.metering ?? -60)) * 100 / 60)))}%`, backgroundColor: colors.purple, height: 6 }} />
      </View>}
      {state === "Recording" ? <Button title="Stop and transcribe" onPress={() => void complete()} /> :
        <Button title="Start recording" disabled={busy || !capability?.ready} onPress={() => void start()} />}
      {(state === "Recording" || state === "Processing") && <Button outline title="Cancel" onPress={() => {
        operation.current?.abort(); void release(); setState("Cancelled");
      }} />}
      <Button outline title={`Language · ${languageLabels[selected]?.[1] || "Automatic"}`} disabled={busy}
        onPress={() => setLanguage(languageLabels[(selected + 1) % languageLabels.length][0])} />
      <View style={styles.row}>{stylesList.map(([id, title]) => <Button key={id} title={title} outline={style !== id} disabled={busy} onPress={() => setStyle(id)} />)}</View>
      {capability && !capability.ready && <Copy>Ask your operator to configure the speech provider.</Copy>}
    </View>
    {result && <View style={[styles.panel, { backgroundColor: colors.panel, borderColor: colors.line }]}>
      <Button title={raw ? "Show formatted" : "Show raw"} outline onPress={() => setRaw(!raw)} />
      {raw ? <Text selectable style={{ color: colors.text }}>{result.raw}</Text> :
        <Input label="Formatted transcript" value={value} onChange={setValue} multiline />}
      <Button title="Share transcript" disabled={!value} onPress={() => void Share.share({ message: raw ? result.raw : value }).catch(problem => setError(errorText(problem)))} />
      {keyboard && <Button title="Prepare text for VoiceFlow keyboard" outline disabled={!value} onPress={() => void transfer()} />}
    </View>}
    {!!notice && <Copy>{notice}</Copy>}
    {!!error && <Copy>{error}</Copy>}
  </>;
}

function DataPage({ page }: { page: "History" | "Dictionary" }) {
  const colors = useTheme();
  const dictionary = page === "Dictionary";
  const [words, setWords] = useState<Word[]>([]);
  const [history, setHistory] = useState<Transcript[]>([]);
  const [trigger, setTrigger] = useState("");
  const [replacement, setReplacement] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const task = dictionary ? api<Word[]>("/dictionary", options).then(setWords)
      : api<Transcript[]>("/dictation/history", options).then(setHistory);
    task.catch(problem => { if (!controller.signal.aborted) setError(errorText(problem)); });
    return () => controller.abort();
  }, [dictionary, revision]);
  function create() {
    setError("");
    api("/dictionary", payload("POST", { trigger, replacement }))
      .then(() => { setTrigger(""); setReplacement(""); setRevision(current => current + 1); })
      .catch(problem => setError(errorText(problem)));
  }
  return <><Heading>{page}</Heading>
    {dictionary && <View style={[styles.panel, { backgroundColor: colors.panel, borderColor: colors.line }]}>
      <Input label="Spoken phrase" value={trigger} onChange={setTrigger}/>
      <Input label="Preferred spelling" value={replacement} onChange={setReplacement}/>
      <Button title="Save word" disabled={!trigger.trim() || !replacement.trim()} onPress={create}/>
    </View>}
    {(dictionary ? words.length === 0 : history.length === 0) && <Copy>No entries yet.</Copy>}
    {dictionary ? words.map(term => <View key={term.id} style={[styles.panel, { borderColor: colors.line }]}>
      <Text style={{ color: colors.text, fontWeight: "700" }}>{term.trigger}</Text><Copy>{term.replacement}</Copy>
    </View>) : history.map(item => <View key={item.id} style={[styles.panel, { borderColor: colors.line }]}>
      <Copy>{new Date(item.created_at).toLocaleString()}</Copy>
      <Text selectable style={{ color: colors.text }}>{item.formatted}</Text>
    </View>)}
    {!!error && <Copy>{error}</Copy>}
  </>;
}

function SettingsPanel({ logout }: { logout: () => void }) {
  const colors = useTheme();
  const [history, setHistory] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api<{ save_history: boolean }>("/settings", { signal: controller.signal }).then(data => setHistory(data.save_history))
      .catch(problem => { if (!controller.signal.aborted) setError(errorText(problem)); });
    return () => controller.abort();
  }, []);
  return <><Heading>Settings</Heading><View style={styles.row}><Text style={{ color: colors.text }}>Save transcription history</Text>
    <Switch value={!!history} disabled={history === null} accessibilityLabel="Save transcription history" onValueChange={value => {
      api<{ save_history: boolean }>("/settings", payload("PATCH", { save_history: value }))
        .then(data => setHistory(data.save_history)).catch(problem => setError(errorText(problem)));
    }} /></View><Button title="Sign out" outline onPress={logout} />{!!error && <Copy>{error}</Copy>}</>;
}

function Mobile() {
  const colors = useTheme();
  const [profile, setProfile] = useState<Profile>();
  const [page, setPage] = useState<Page>("Home");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    restore().then(found => found ? api<Profile>("/auth/me") : undefined)
      .then(value => { if (active) setProfile(value); })
      .catch(problem => { if (active) setError(errorText(problem)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function login() {
    setError("");
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      setPassword("");
      setProfile(await api<Profile>("/auth/me"));
    } catch (problem) {
      setError(problem instanceof RequestError ? problem.message : errorText(problem));
    } finally { setLoading(false); }
  }

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.screen}>
      {!profile ? <>
        <Heading>VoiceFlow AI</Heading><Copy>Sign in with your VoiceFlow workspace account.</Copy>
        <Input label="Email" value={email} onChange={setEmail} email/>
        <Input label="Password" value={password} onChange={setPassword} secure/>
        <Button title={loading ? "Working…" : "Sign in"} disabled={loading || !email || !password} onPress={() => void login()}/>
      </> : page === "Home" ? <><Heading>Hello, {profile.name}</Heading><Copy>{apiOrigin()}</Copy><Button title="Open Dictation" onPress={() => setPage("Dictation")}/></>
        : page === "Dictation" ? <Studio/>
        : page === "Settings" ? <SettingsPanel logout={() => {
          void signOut().catch(problem => setError(errorText(problem))).finally(() => { setProfile(undefined); setPage("Home"); });
        }}/>
        : <DataPage key={page} page={page}/>}
      {!!error && <Copy>{error}</Copy>}
    </ScrollView>
    {profile && <View accessibilityRole="tablist" style={[styles.tabs, { borderColor: colors.line }]}>
      {pages.map(item => <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: item === page }}
        onPress={() => setPage(item)} style={styles.tab}><Text style={{ color: colors.text, fontSize: 11,
          fontWeight: item === page ? "800" : "500" }}>{item}</Text></Pressable>)}
    </View>}
  </SafeAreaView>;
}

export default function App() { return <SafeAreaProvider><Mobile/></SafeAreaProvider>; }

const styles = StyleSheet.create({
  screen: { padding: 20, gap: 15, maxWidth: 720, width: "100%", alignSelf: "center" },
  title: { fontSize: 38, fontWeight: "800", letterSpacing: -1.6 },
  copy: { fontSize: 15, lineHeight: 22 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7 },
  button: { minHeight: 44, justifyContent: "center", alignItems: "center", borderWidth: 1, borderRadius: 11, paddingHorizontal: 11 },
  buttonText: { fontWeight: "700", fontSize: 14 },
  field: { gap: 5 },
  input: { borderWidth: 1, borderRadius: 8, minHeight: 44, padding: 9, fontSize: 16 },
  tabs: { borderTopWidth: 1, flexDirection: "row", justifyContent: "space-around" },
  tab: { minHeight: 48, justifyContent: "center", paddingHorizontal: 5 },
  panel: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 10 },
  level: { borderWidth: 1, borderRadius: 4, overflow: "hidden" }
});
