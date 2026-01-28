import { useFocusEffect, useRouter } from "expo-router";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { auth } from "../lib/firebaseConfig";
import { getResourceEndpoint, showAlert } from "../lib/util";
import { useAuth } from "./auth";
import { useMessaging } from "./messaging";

type Party = {
  id: string;
  title: string;
  details: string;
  scheduled_for: string;
  location: string;
  state: string;
  invite_state: string;
};

export default function Home() {
  const { user, guest, loading } = useAuth();
  const { unregisterDevice } = useMessaging();
  const [parties, setParties] = useState<Party[]>([]);
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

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

  useFocusEffect(
    useCallback(() => {
      const loadParties = async () => {
        if (user && guest) {
          try {
            const token = await user.getIdToken();
            const endpoint = getResourceEndpoint();
            const invitesRes = await fetch(
              `${endpoint}/invite?guest_id=${guest.id}`,
              {
                headers: { Authorization: `Bearer ${token}` },
              },
            );

            if (invitesRes.ok) {
              const invites = await invitesRes.json();
              if (Array.isArray(invites)) {
                const partyPromises = invites.map(async (invite: any) => {
                  const partyRes = await fetch(
                    `${endpoint}/party/${invite.party_id}`,
                    {
                      headers: { Authorization: `Bearer ${token}` },
                    },
                  );
                  if (partyRes.ok) {
                    const party = await partyRes.json();
                    return {
                      ...party,
                      invite_state: invite.state || "pending",
                    };
                  }
                  return null;
                });
                const partiesData = await Promise.all(partyPromises);
                setParties(partiesData.filter((p) => p !== null));
              }
            }
          } catch (error) {
            console.error("Error loading parties:", error);
          }
        }
      };
      loadParties();
    }, [user, guest]),
  );

  const handleSignOut = async () => {
    try {
      await unregisterDevice();
      await signOut(auth);
    } catch (e: any) {
      showAlert("Error", e.message);
    }
  };

  const handleAuthentication = async () => {
    if (!email || !password || (isSignUp && (!name || !phone))) {
      showAlert("Error", "Please fill in all fields.");
      return;
    }

    setIsAuthenticating(true);
    try {
      if (isSignUp) {
        const userCredential = await createUserWithEmailAndPassword(
          auth,
          email,
          password,
        );
        const token = await userCredential.user.getIdToken();
        const endpoint = getResourceEndpoint();
        await fetch(`${endpoint}/guest`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ name, email, phone }),
        });
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (e: any) {
      showAlert("Error", e.message);
    } finally {
      setIsAuthenticating(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!user) {
    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.container}
      >
        <ScrollView
          contentContainerStyle={[styles.scrollContent, styles.centered]}
        >
          <Text style={styles.header}>
            {isSignUp ? "Create Account" : "Welcome Back"}
          </Text>

          {isSignUp && (
            <>
              <TextInput
                style={styles.input}
                placeholder="Full Name"
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
              <TextInput
                style={styles.input}
                placeholder="Phone Number"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
              />
            </>
          )}

          <TextInput
            style={styles.input}
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <TextInput
            style={styles.input}
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          <TouchableOpacity
            style={styles.authButton}
            onPress={handleAuthentication}
            disabled={isAuthenticating}
          >
            {isAuthenticating ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.authButtonText}>
                {isSignUp ? "Sign Up" : "Login"}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setIsSignUp(!isSignUp)}>
            <Text style={styles.toggleText}>
              {isSignUp
                ? "Already have an account? Login"
                : "Don't have an account? Sign Up"}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={parties}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.scrollContent}
        ListHeaderComponent={
          <>
            <Text style={styles.header}>PartyParty! Guest App</Text>
            <Text style={styles.subHeader}>Your Parties</Text>
          </>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.item}
            onPress={() => router.push(`/${item.id}`)}
          >
            <View style={styles.itemHeader}>
              <Text style={styles.itemTitle}>{item.title}</Text>
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: getStatusColor(item.invite_state) },
                ]}
              >
                <Text style={styles.statusText}>{item.invite_state}</Text>
              </View>
            </View>
            <Text style={styles.itemSubtitle}>
              {new Date(item.scheduled_for).toLocaleString()}
            </Text>
          </TouchableOpacity>
        )}
        ListFooterComponent={
          <TouchableOpacity
            style={styles.signOutButton}
            onPress={handleSignOut}
          >
            <Text style={styles.signOutText}>Sign Out</Text>
          </TouchableOpacity>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  centered: { justifyContent: "center", flexGrow: 1 },
  scrollContent: { padding: 20 },
  header: {
    fontSize: 28,
    fontWeight: "bold",
    marginBottom: 20,
    textAlign: "center",
    color: "#333",
  },
  input: {
    backgroundColor: "#fff",
    padding: 15,
    borderRadius: 8,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: "#ddd",
  },
  authButton: {
    backgroundColor: "#007bff",
    padding: 15,
    borderRadius: 8,
    alignItems: "center",
    marginBottom: 15,
  },
  authButtonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
  toggleText: { color: "#007bff", textAlign: "center", fontSize: 16 },
  sectionContainer: {
    marginBottom: 15,
    backgroundColor: "#fff",
    borderRadius: 8,
    overflow: "hidden",
    elevation: 2,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.2,
        shadowRadius: 1.41,
      },
    }),
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 15,
    backgroundColor: "#fff",
  },
  sectionTitle: { fontSize: 18, fontWeight: "600", color: "#333" },
  chevron: { fontSize: 18, color: "#666" },
  itemsContainer: {
    backgroundColor: "#fafafa",
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },
  itemButton: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
    paddingLeft: 30,
  },
  itemText: { fontSize: 16, color: "#007bff" },
  subHeader: {
    fontSize: 20,
    fontWeight: "600",
    marginBottom: 15,
    color: "#555",
  },
  item: {
    backgroundColor: "#fff",
    padding: 15,
    borderRadius: 8,
    marginBottom: 10,
    elevation: 2,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.2,
        shadowRadius: 1.41,
      },
    }),
  },
  itemTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 4,
  },
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 15,
    marginRight: 10,
    minWidth: 80,
    alignItems: "center",
  },
  statusText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "bold",
    textTransform: "capitalize",
  },
  itemSubtitle: { fontSize: 14, color: "#666" },
  signOutButton: {
    marginTop: 20,
    padding: 15,
    backgroundColor: "#ff4444",
    borderRadius: 8,
    alignItems: "center",
  },
  signOutText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
});
