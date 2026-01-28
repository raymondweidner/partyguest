import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { getResourceEndpoint, showAlert } from "../lib/util";
import { useAuth } from "./auth";

type Party = {
  id: string;
  title: string;
  details: string;
  scheduled_for: string;
  location: string;
  state: string;
};

type Invite = {
  id: string;
  party_id: string;
  guest_id: string;
  state: string;
};

const STATES = ["pending", "accepted", "declined", "maybe"];

export default function PartyDetail() {
  const { id } = useLocalSearchParams();
  const { user, guest } = useAuth();

  const [party, setParty] = useState<Party | null>(null);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [selectedState, setSelectedState] = useState<string>("pending");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      if (user && guest && id) {
        try {
          const token = await user.getIdToken();
          const endpoint = getResourceEndpoint();

          // Fetch Party Details
          const partyRes = await fetch(`${endpoint}/party/${id}`, {
            headers: { Authorization: `Bearer ${token}` },
          });

          if (partyRes.ok) {
            const partyData = await partyRes.json();
            setParty(partyData);
          } else {
            showAlert("Error", "Failed to load party details");
          }

          // Fetch Invite Details
          const invitesRes = await fetch(
            `${endpoint}/invite?guest_id=${guest.id}`,
            {
              headers: { Authorization: `Bearer ${token}` },
            },
          );

          if (invitesRes.ok) {
            const invites = await invitesRes.json();
            const foundInvite = invites.find(
              (inv: Invite) => inv.party_id === id,
            );
            if (foundInvite) {
              setInvite(foundInvite);
              setSelectedState(foundInvite.state || "pending");
            }
          }
        } catch (error) {
          console.error("Error loading data:", error);
          showAlert("Error", "An error occurred while loading data");
        } finally {
          setLoading(false);
        }
      }
    };
    loadData();
  }, [user, guest, id]);

  const handleRSVP = async () => {
    if (!invite || !user) return;

    if (selectedState === invite.state) {
      showAlert("Info", "No changes to save.");
      return;
    }

    setSaving(true);
    try {
      const token = await user.getIdToken();
      const endpoint = getResourceEndpoint();

      const res = await fetch(`${endpoint}/invite/${invite.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ state: selectedState }),
      });

      if (res.ok) {
        const updatedInvite = await res.json();
        setInvite(updatedInvite);
        showAlert("Success", "RSVP updated!");
      } else {
        showAlert("Error", "Failed to update RSVP");
      }
    } catch (error) {
      console.error("Error saving RSVP:", error);
      showAlert("Error", "An error occurred while saving");
    } finally {
      setSaving(false);
    }
  };

  const getStatusColor = (state: string) => {
    switch (state) {
      case "accepted":
        return "#4CAF50";
      case "declined":
        return "#F44336";
      case "maybe":
        return "#FF9800";
      default:
        return "#9E9E9E";
    }
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!party) {
    return (
      <View style={styles.centered}>
        <Text>Party not found.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{ title: "Party Details", headerBackTitle: "Back" }}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{party.title}</Text>
        <Text style={styles.date}>
          {new Date(party.scheduled_for).toLocaleString()}
        </Text>
        <Text style={styles.location}>{party.location}</Text>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Details</Text>
          <Text style={styles.details}>{party.details}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Your RSVP</Text>
          <TouchableOpacity
            style={[
              styles.dropdownSelector,
              { borderColor: getStatusColor(selectedState) },
            ]}
            onPress={() => setModalVisible(true)}
          >
            <Text
              style={[
                styles.dropdownText,
                { color: getStatusColor(selectedState) },
              ]}
            >
              {selectedState.charAt(0).toUpperCase() + selectedState.slice(1)}
            </Text>
            <Text style={styles.dropdownIcon}>▼</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.rsvpButton, { opacity: saving ? 0.7 : 1 }]}
          onPress={handleRSVP}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.rsvpButtonText}>RSVP</Text>
          )}
        </TouchableOpacity>
      </View>

      <Modal
        visible={modalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setModalVisible(false)}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Status</Text>
            {STATES.map((state) => (
              <TouchableOpacity
                key={state}
                style={styles.modalItem}
                onPress={() => {
                  setSelectedState(state);
                  setModalVisible(false);
                }}
              >
                <Text
                  style={[
                    styles.modalItemText,
                    state === selectedState && {
                      color: getStatusColor(state),
                      fontWeight: "bold",
                    },
                  ]}
                >
                  {state.charAt(0).toUpperCase() + state.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  content: { padding: 20 },
  title: { fontSize: 24, fontWeight: "bold", color: "#333", marginBottom: 8 },
  date: { fontSize: 16, color: "#666", marginBottom: 4 },
  location: { fontSize: 16, color: "#666", marginBottom: 20 },
  section: { marginBottom: 24 },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
    marginBottom: 12,
  },
  details: { fontSize: 16, color: "#444", lineHeight: 24 },
  dropdownSelector: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 15,
    backgroundColor: "#fff",
    borderRadius: 8,
    borderWidth: 2,
  },
  dropdownText: { fontSize: 18, fontWeight: "bold" },
  dropdownIcon: { fontSize: 14, color: "#666" },
  footer: {
    padding: 20,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },
  rsvpButton: {
    backgroundColor: "#007bff",
    padding: 16,
    borderRadius: 8,
    alignItems: "center",
  },
  rsvpButtonText: { color: "#fff", fontSize: 18, fontWeight: "bold" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    minHeight: 300,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 20,
    textAlign: "center",
  },
  modalItem: {
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  modalItemText: { fontSize: 18, textAlign: "center", color: "#333" },
});
