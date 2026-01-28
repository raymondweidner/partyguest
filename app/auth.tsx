import { onAuthStateChanged, User } from "firebase/auth";
import React, { createContext, useContext, useEffect, useState } from "react";
import { auth } from "../lib/firebaseConfig";
import { getResourceEndpoint } from "../lib/util";

export interface Guest {
  id: string;
  user_id: string;
  email: string;
}

interface AuthContextType {
  user: User | null;
  guest: Guest | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  guest: null,
  loading: true,
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [guest, setGuest] = useState<Guest | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const token = await firebaseUser.getIdToken();
          const endpoint = getResourceEndpoint();
          let foundGuest: Guest | null = null;

          console.log("Syncing guest for user:", firebaseUser.uid);
          console.log("Token:", token);

          // 1. Search by user ID
          const byIdRes = await fetch(
            `${endpoint}/guest?user_id=${firebaseUser.uid}`,
            {
              headers: { Authorization: `Bearer ${token}` },
            },
          );
          if (byIdRes.ok) {
            const byIdData = await byIdRes.json();
            if (Array.isArray(byIdData) && byIdData.length > 0) {
              foundGuest = byIdData[0];
            }
          }

          // 2. Search by email if not found
          if (!foundGuest && firebaseUser.email) {
            const byEmailRes = await fetch(
              `${endpoint}/guest?email=${encodeURIComponent(firebaseUser.email)}`,
              {
                headers: { Authorization: `Bearer ${token}` },
              },
            );
            if (byEmailRes.ok) {
              const byEmailData = await byEmailRes.json();
              if (Array.isArray(byEmailData) && byEmailData.length > 0) {
                foundGuest = byEmailData[0];
                // 3. Update user_id if found by email
                if (foundGuest && foundGuest.user_id !== firebaseUser.uid) {
                  const updateRes = await fetch(
                    `${endpoint}/guest/${foundGuest.id}`,
                    {
                      method: "PUT",
                      headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                      },
                      body: JSON.stringify({ user_id: firebaseUser.uid }),
                    },
                  );
                  if (updateRes.ok) {
                    foundGuest = await updateRes.json();
                  }
                }
              }
            }
          }

          // 4. Create if not found
          if (!foundGuest) {
            const createRes = await fetch(`${endpoint}/guests`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                user_id: firebaseUser.uid,
                email: firebaseUser.email,
              }),
            });
            if (createRes.ok) {
              foundGuest = await createRes.json();
            }
          }

          setGuest(foundGuest);
          setUser(firebaseUser);
        } catch (error) {
          console.error("Error syncing guest:", error);
          setUser(firebaseUser);
        }
      } else {
        setUser(null);
        setGuest(null);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  return (
    <AuthContext.Provider value={{ user, guest, loading }}>
      {children}
    </AuthContext.Provider>
  );
}
