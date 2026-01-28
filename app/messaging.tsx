import messaging from "@react-native-firebase/messaging";
import { getApp } from "firebase/app";
import {
    deleteToken as deleteWebToken,
    getMessaging,
    getToken as getWebToken,
    onMessage,
} from "firebase/messaging";
import React, { createContext, useContext, useEffect, useState } from "react";
import { Platform } from "react-native";
import { getResourceEndpoint, showAlert } from "../lib/util";
import { useAuth } from "./auth";

type MessagingContextType = {
  token: string | null;
  unregisterDevice: () => Promise<void>;
};

const MessagingContext = createContext<MessagingContextType>({
  token: null,
  unregisterDevice: async () => {},
});

export const useMessaging = () => useContext(MessagingContext);

export const MessagingProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const { user } = useAuth();
  const [token, setToken] = useState<string | null>(null);

  const unregisterDevice = async () => {
    try {
      if (Platform.OS === "web") {
        const app = getApp();
        const webMessaging = getMessaging(app);
        await deleteWebToken(webMessaging);
      } else {
        await messaging().deleteToken();
      }
      setToken(null);
    } catch (error) {
      console.error("Failed to unregister device:", error);
    }
  };

  useEffect(() => {
    let unsubscribeOnTokenRefresh: (() => void) | undefined;

    const configureMessaging = async () => {
      if (!user) {
        console.log("FCM configuration skipped: No user logged in.");
        setToken(null);
        return;
      }

      if (Platform.OS === "web") {
        try {
          const app = getApp();
          const webMessaging = getMessaging(app);
          const permission = await Notification.requestPermission();

          if (permission === "granted") {
            // TODO: Replace with your generated VAPID key from Firebase Console
            const vapidKey =
              "BD1Se4bOz-TfdOpF24iXQIEMBzYXAmxhx1l6L1o1gx7I4B13i__koLzFjwnRwJbpVBZWI9cAqdT9EOmO2pWqbt8";
            const fcmToken = await getWebToken(webMessaging, { vapidKey });

            if (fcmToken) {
              console.log("Requested FCM Token", fcmToken);
              setToken(fcmToken);
              await syncUserDevice(user, fcmToken);
            }

            const unsubscribe = onMessage(webMessaging, (payload) => {
              showAlert(
                payload.notification?.title || "New Message",
                payload.notification?.body || "",
              );
            });

            unsubscribeOnTokenRefresh = () => unsubscribe();
          }
        } catch (error) {
          console.error("Web messaging configuration failed:", error);
        }
        return;
      }

      try {
        // Request permissions (required for iOS)
        const authStatus = await messaging().requestPermission();
        const enabled =
          authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
          authStatus === messaging.AuthorizationStatus.PROVISIONAL;

        if (enabled) {
          // Get the current token
          const fcmToken = await messaging().getToken();
          console.log("Requested FCM Token", fcmToken);
          await syncUserDevice(user, fcmToken);
          setToken(fcmToken);

          // Listen for token refreshes
          unsubscribeOnTokenRefresh = messaging().onTokenRefresh(
            async (newToken) => {
              console.log("Refreshed FCM Token", newToken);
              setToken(newToken);
              await syncUserDevice(user, newToken);
            },
          );
        }
      } catch (error) {
        console.error("Messaging configuration failed:", error);
      }
    };

    configureMessaging();

    return () => {
      if (unsubscribeOnTokenRefresh) {
        unsubscribeOnTokenRefresh();
      }
    };
  }, [user]);

  const syncUserDevice = async (currentUser: any, deviceToken: string) => {
    try {
      const idToken = await currentUser.getIdToken();
      const endpoint = getResourceEndpoint();
      const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      };

      const checkRes = await fetch(
        `${endpoint}/user_device?token=${encodeURIComponent(deviceToken)}`,
        { headers },
      );

      if (checkRes.ok) {
        const devices = await checkRes.json();
        if (Array.isArray(devices) && devices.length > 0) {
          console.log(
            "Device already registered",
            `Device ID: ${devices[0].id}`,
          );
          await fetch(`${endpoint}/user_device/${devices[0].id}`, {
            method: "PUT",
            headers,
            body: JSON.stringify({
              user_id: currentUser.uid,
              updated_at: new Date().toISOString(),
            }),
          });
        } else {
          console.log("Registering new device", `Token: ${deviceToken}`);
          await fetch(`${endpoint}/user_device`, {
            method: "POST",
            headers,
            body: JSON.stringify({
              user_id: currentUser.uid,
              token: deviceToken,
              platform: Platform.OS,
              updated_at: new Date().toISOString(),
            }),
          });
        }
      }
    } catch (error) {
      console.error("Failed to sync user device:", error);
    }
  };

  return (
    <MessagingContext.Provider value={{ token, unregisterDevice }}>
      {children}
    </MessagingContext.Provider>
  );
};
