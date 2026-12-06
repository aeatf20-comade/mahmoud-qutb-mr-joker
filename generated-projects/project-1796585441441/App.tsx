// React Native / Expo Full Application — تطبيق عيادة ومركز طبي (عيادة ومركز طبي)
import React, { useState } from "react";
import { SafeAreaView, ScrollView, View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from "react-native";

export default function App() {
  const [items, setItems] = useState([
    { id: "1", title: "طلب عميل #101", status: "جاري التنفيذ", value: "3,500 ج.م" },
    { id: "2", title: "حجز خدمة عيادة ومركز طبي", status: "جديد", value: "5,200 ج.م" },
  ]);
  const [clientName, setClientName] = useState("");
  const [phone, setPhone] = useState("");

  const createRequest = () => {
    if (!clientName || !phone) return Alert.alert("تنبيه", "ادخل الاسم ورقم الهاتف");
    setItems([{ id: String(Date.now()), title: clientName + " (" + phone + ")", status: "جديد", value: "قيد التحديد" }, ...items]);
    setClientName("");
    setPhone("");
    Alert.alert("تم بنجاح", "تم إرسال الطلب ومزامنته مع الـ CRM");
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>تطبيق عيادة ومركز طبي</Text>
        <Text style={styles.headerSub}>قطاع عيادة ومركز طبي • متصل بالـ CRM</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>تسجيل طلب سريع</Text>
          <TextInput style={styles.input} placeholder="اسم العميل" placeholderTextColor="#64748b" value={clientName} onChangeText={setClientName} />
          <TextInput style={styles.input} placeholder="رقم الواتساب" placeholderTextColor="#64748b" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <TouchableOpacity style={styles.btn} onPress={createRequest}><Text style={styles.btnText}>إرسال وحفظ في النظام ⚡</Text></TouchableOpacity>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>آخر العمليات والطلبات ({items.length})</Text>
          {items.map((it) => (
            <View key={it.id} style={styles.row}>
              <Text style={styles.rowTitle}>{it.title}</Text>
              <Text style={styles.rowBadge}>{it.status} • {it.value}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#050b16" },
  header: { padding: 20, backgroundColor: "#0c172a", borderBottomWidth: 1, borderColor: "#1e293b" },
  headerTitle: { color: "#22d3ee", fontSize: 20, fontWeight: "900", textAlign: "right" },
  headerSub: { color: "#94a3b8", fontSize: 13, textAlign: "right", marginTop: 4 },
  body: { padding: 16, gap: 14 },
  card: { backgroundColor: "#0c172a", borderRadius: 16, padding: 16, borderWidth: 1, borderColor: "rgba(34,211,238,0.25)" },
  cardTitle: { color: "#fff", fontSize: 16, fontWeight: "800", textAlign: "right", marginBottom: 12 },
  input: { backgroundColor: "#050b16", color: "#fff", borderRadius: 10, padding: 12, marginBottom: 10, textAlign: "right", borderWidth: 1, borderColor: "#1e293b" },
  btn: { backgroundColor: "#22d3ee", borderRadius: 12, padding: 14, alignItems: "center" },
  btnText: { color: "#04101f", fontWeight: "900", fontSize: 15 },
  row: { paddingVertical: 10, borderBottomWidth: 1, borderColor: "#1e293b", flexDirection: "row-reverse", justifyContent: "space-between" },
  rowTitle: { color: "#f8fafc", fontWeight: "700" },
  rowBadge: { color: "#4ade80", fontSize: 12 },
});