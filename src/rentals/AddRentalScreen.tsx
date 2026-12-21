import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { addRental, addUnit, type CommandContext, RentalError } from '../commands/rentalCommands';
import { money } from '../domain/money';
import { placeName, tenantLeases } from '../domain/portfolio';
import { usePortfolio } from '../portfolio/usePortfolio';
import { pakistanDate, type PakistanDate } from '../platform/clock';
import { type RentalFormError, rentalStrings as s } from './strings';

// Whole rupees only; blank counts as zero (the advance is optional).
function parseRupees(text: string) {
  const trimmed = text.trim().replace(/,/g, '');
  if (trimmed === '') return money(0);
  if (!/^\d+$/.test(trimmed)) throw new RentalFormFault('amount-invalid');
  return money(Number(trimmed));
}
class RentalFormFault extends Error {
  constructor(readonly code: RentalFormError) {
    super(code);
  }
}

export function AddRentalScreen({ ctx, today, onDone }: { ctx: CommandContext; today: PakistanDate; onDone: () => void }) {
  const { portfolio } = usePortfolio();
  const [existing, setExisting] = useState(false);
  const [address, setAddress] = useState('');
  const [unitIds, setUnitIds] = useState<string[]>([]);
  const [newUnitName, setNewUnitName] = useState('');
  const [returning, setReturning] = useState<string | null>(null); // an existing tenant's id
  const [tenantName, setTenantName] = useState('');
  const [phone, setPhone] = useState('');
  const [cnic, setCnic] = useState('');
  const [alternate, setAlternate] = useState('');
  const [notes, setNotes] = useState('');
  const [rent, setRent] = useState('');
  const [advance, setAdvance] = useState('');
  const [startDate, setStartDate] = useState<string>(today);
  const [error, setError] = useState<RentalFormError | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = (e: unknown) => setError(e instanceof RentalError || e instanceof RentalFormFault ? e.code : 'unknown');

  async function save() {
    setError(null);
    let date: PakistanDate;
    try {
      date = pakistanDate(startDate.trim());
    } catch {
      return setError('date-invalid');
    }
    setBusy(true);
    try {
      await addRental(ctx, portfolio, {
        place: existing ? { kind: 'existing', unitIds } : { kind: 'new', address },
        tenant: returning ? { existingId: returning } : { name: tenantName, phone, cnic, alternateContact: alternate, notes },
        rent: parseRupees(rent),
        advanceAgreed: parseRupees(advance),
        startDate: date,
      });
      onDone();
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  }

  async function addNewUnit(propertyId: string) {
    setError(null);
    try {
      await addUnit(ctx, portfolio, { propertyId, name: newUnitName });
      setNewUnitName('');
    } catch (e) {
      fail(e);
    }
  }

  const toggle = (id: string) => setUnitIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const field = (label: string, value: string, onChange: (v: string) => void, extra: object = {}) => (
    <TextInput accessibilityLabel={label} placeholder={label} value={value} onChangeText={onChange} style={styles.input} {...extra} />
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {portfolio.properties.length > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel={existing ? s.useNewProperty : s.useExistingProperty} onPress={() => setExisting(!existing)}>
          <Text style={styles.link}>{existing ? s.useNewProperty : s.useExistingProperty}</Text>
        </Pressable>
      )}
      {existing ? (
        <View style={styles.group}>
          <Text>{s.pickUnits}</Text>
          {portfolio.units.filter((u) => !u.archived).map((u) => {
            const label = placeName(portfolio, u.id);
            return (
              <Pressable key={u.id} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: unitIds.includes(u.id) }} onPress={() => toggle(u.id)} style={[styles.choice, unitIds.includes(u.id) && styles.chosen]}>
                <Text>{label}</Text>
              </Pressable>
            );
          })}
          {field(s.newUnitName, newUnitName, setNewUnitName)}
          {portfolio.properties.filter((p) => !p.archived).map((p) => (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={s.addUnit} onPress={() => addNewUnit(p.id)}>
              <Text style={styles.link}>{`${s.addUnit}: ${p.address}`}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        field(s.address, address, setAddress)
      )}
      {portfolio.tenants.length > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel={returning ? s.newTenant : s.returningTenant} onPress={() => setReturning(returning ? null : '')}>
          <Text style={styles.link}>{returning !== null ? s.newTenant : s.returningTenant}</Text>
        </Pressable>
      )}
      {returning !== null ? (
        <View style={styles.group}>
          {portfolio.tenants.map((t) => (
            <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={t.name} accessibilityState={{ selected: returning === t.id }} onPress={() => setReturning(t.id)} style={[styles.choice, returning === t.id && styles.chosen]}>
              <Text>{t.name}</Text>
            </Pressable>
          ))}
          {returning !== '' && (
            <View style={styles.group}>
              <Text>{s.pastLeases}</Text>
              {tenantLeases(portfolio, returning).map((l) => (
                <Text key={l.id}>{s.pastLease(l.unitIds.map((id) => placeName(portfolio, id)).join(', '), l.startDate, l.endDate)}</Text>
              ))}
            </View>
          )}
        </View>
      ) : (
        <>
          {field(s.tenantName, tenantName, setTenantName)}
          {field(s.tenantPhone, phone, setPhone, { keyboardType: 'phone-pad' })}
          {field(s.cnic, cnic, setCnic, { keyboardType: 'number-pad' })}
          {field(s.alternate, alternate, setAlternate)}
          {field(s.notes, notes, setNotes, { multiline: true })}
        </>
      )}
      {field(s.rent, rent, setRent, { keyboardType: 'number-pad' })}
      {field(s.advance, advance, setAdvance, { keyboardType: 'number-pad' })}
      {field(s.startDate, startDate, setStartDate)}
      {error && <Text style={styles.error}>{s.error(error)}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel={s.save} disabled={busy} onPress={save} style={styles.button}>
        <Text style={styles.buttonText}>{s.save}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={s.cancel} onPress={onDone}>
        <Text style={styles.link}>{s.cancel}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 12 },
  group: { gap: 8 },
  input: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12 },
  choice: { borderWidth: 1, borderColor: '#B8B3A3', borderRadius: 8, padding: 10 },
  chosen: { backgroundColor: '#DCE9E6', borderColor: '#0F4C45' },
  error: { color: '#B3261E' },
  button: { backgroundColor: '#0F4C45', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#F4F0E5' },
  link: { color: '#0F4C45', textAlign: 'center', paddingVertical: 8 },
});
