import { useState } from 'react';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useHydrationStore } from '@/src/stores/hydrationStore';
import { colors, radius, spacing } from '@/src/theme';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.settingRow}>
      <Text style={styles.settingLabel}>{label}</Text>
      <Text style={styles.settingValue}>{value}</Text>
    </View>
  );
}

export default function SettingsScreen() {
  const { name, weightKg, dailyGoalMl, setProfile, setGoal } = useHydrationStore();
  const [editName, setEditName] = useState('');
  const [editWeight, setEditWeight] = useState('');
  const [editGoal, setEditGoal] = useState('');
  const [editing, setEditing] = useState(false);

  const startEdit = () => {
    setEditName(name);
    setEditWeight(weightKg?.toString() ?? '');
    setEditGoal(dailyGoalMl.toString());
    setEditing(true);
  };

  const saveEdit = () => {
    const w = parseFloat(editWeight);
    if (!editName.trim()) { Alert.alert('Name required'); return; }
    if (isNaN(w) || w < 20 || w > 300) { Alert.alert('Enter a valid weight (20–300 kg)'); return; }
    const g = parseInt(editGoal, 10);
    if (!isNaN(g) && g > 0) setGoal(g);
    else setProfile(editName.trim(), w);
    if (!isNaN(g) && g > 0) {
      setProfile(editName.trim(), w);
      setGoal(g);
    } else {
      setProfile(editName.trim(), w);
    }
    setEditing(false);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>Settings</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Profile</Text>
          {editing ? (
            <>
              <Text style={styles.fieldLabel}>Name</Text>
              <TextInput
                style={styles.input}
                value={editName}
                onChangeText={setEditName}
                placeholder="Your name"
                placeholderTextColor={colors.textSubtle}
              />
              <Text style={styles.fieldLabel}>Weight (kg)</Text>
              <TextInput
                style={styles.input}
                value={editWeight}
                onChangeText={setEditWeight}
                keyboardType="decimal-pad"
                placeholder="e.g. 70"
                placeholderTextColor={colors.textSubtle}
              />
              <Text style={styles.fieldLabel}>Daily goal (ml)</Text>
              <TextInput
                style={styles.input}
                value={editGoal}
                onChangeText={setEditGoal}
                keyboardType="number-pad"
                placeholder={`${dailyGoalMl}`}
                placeholderTextColor={colors.textSubtle}
              />
              <View style={styles.editRow}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditing(false)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.saveBtn} onPress={saveEdit}>
                  <Text style={styles.saveText}>Save</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>
              <Row label="Name" value={name || '—'} />
              <Row label="Weight" value={weightKg ? `${weightKg} kg` : '—'} />
              <Row label="Daily goal" value={`${dailyGoalMl} ml`} />
              <TouchableOpacity style={styles.editBtn} onPress={startEdit}>
                <Text style={styles.editBtnText}>Edit profile</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>About</Text>
          <Row label="App" value="HydroLog" />
          <Row label="Formula" value="35 ml / kg body weight" />
          <Row label="Storage" value="Local (AsyncStorage)" />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingHorizontal: spacing.md, paddingBottom: 40, paddingTop: spacing.md },
  pageTitle: { fontSize: 26, fontWeight: '700', color: colors.primaryDark, marginBottom: spacing.lg },

  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTitle: { fontSize: 13, fontWeight: '700', color: colors.textSubtle, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: spacing.sm },

  settingRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  settingLabel: { fontSize: 15, color: colors.text },
  settingValue: { fontSize: 15, color: colors.textSubtle, fontWeight: '500' },

  fieldLabel: { fontSize: 13, color: colors.textSubtle, marginBottom: 4, marginTop: spacing.sm },
  input: {
    borderWidth: 1.5, borderColor: colors.primaryBorder, borderRadius: radius.sm,
    paddingVertical: 10, paddingHorizontal: 12, fontSize: 16, color: colors.text,
  },
  editRow: { flexDirection: 'row', gap: 8, marginTop: spacing.md },
  cancelBtn: { flex: 1, paddingVertical: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.primaryBorder, alignItems: 'center' },
  cancelText: { color: colors.textSubtle, fontWeight: '500' },
  saveBtn: { flex: 1, paddingVertical: 12, borderRadius: radius.sm, backgroundColor: colors.primary, alignItems: 'center' },
  saveText: { color: colors.white, fontWeight: '600' },

  editBtn: {
    marginTop: spacing.md, backgroundColor: colors.primaryLight,
    borderRadius: radius.sm, paddingVertical: 12, alignItems: 'center',
    borderWidth: 1, borderColor: colors.primaryBorder,
  },
  editBtnText: { fontSize: 15, fontWeight: '600', color: colors.primary },
});
