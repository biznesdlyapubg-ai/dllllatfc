import React, { useEffect, useState } from 'react';
import { StyleSheet, View, Text, TextInput, Button, Alert } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SERVER_URL = 'https://ТВОЙ_ДОМЕН.pythonanywhere.com';
const LOCATION_TASK_NAME = 'BACKGROUND_LOCATION_TASK';

TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error) return;
  if (data) {
    const { locations } = data;
    const loc = locations[0];
    const userId = await AsyncStorage.getItem('user_id');
    if (loc && userId) {
      fetch(`${SERVER_URL}/location`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          lat: loc.coords.latitude,
          lon: loc.coords.longitude,
        }),
      }).catch(() => {});
    }
  }
});

export default function App() {
  const [userId, setUserId] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [friendInput, setFriendInput] = useState('');
  const [friends, setFriends] = useState([]);
  const [myLocation, setMyLocation] = useState(null);

  useEffect(() => {
    setup();
  }, []);

  useEffect(() => {
    if (!userId) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${SERVER_URL}/friends_locations/${userId}`);
        const data = await res.json();
        setFriends(data);
      } catch (e) {}
    }, 5000);
    return () => clearInterval(interval);
  }, [userId]);

  const setup = async () => {
    let id = await AsyncStorage.getItem('user_id');
    if (!id) {
      id = 'user_' + Math.random().toString(36).substring(2, 10);
      await AsyncStorage.setItem('user_id', id);
    }
    setUserId(id);

    const regRes = await fetch(`${SERVER_URL}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: id, name: 'Друг ' + id.slice(-4) }),
    });
    const regData = await regRes.json();
    setInviteCode(regData.invite_code);

    const { status: fg } = await Location.requestForegroundPermissionsAsync();
    if (fg !== 'granted') {
      Alert.alert('Ошибка', 'Нет доступа к геопозиции');
      return;
    }
    const { status: bg } = await Location.requestBackgroundPermissionsAsync();
    if (bg !== 'granted') {
      Alert.alert('Внимание', 'Выберите «Разрешать всегда» в настройках');
    }

    const current = await Location.getCurrentPositionAsync({});
    setMyLocation(current.coords);

    const hasStarted = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
    if (!hasStarted) {
      await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
        accuracy: Location.Accuracy.High,
        timeInterval: 5000,
        distanceInterval: 5,
        foregroundService: {
          notificationTitle: 'Отслеживание включено',
          notificationBody: 'Ваша геопозиция передается друзьям',
        },
      });
    }
  };

  const handleAddFriend = async () => {
    if (!friendInput) return;
    const res = await fetch(`${SERVER_URL}/add_friend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId, invite_code: friendInput }),
    });
    const data = await res.json();
    if (data.error) {
      Alert.alert('Ошибка', data.error);
    } else {
      Alert.alert('Готово', 'Друг добавлен!');
      setFriendInput('');
    }
  };

  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        showsUserLocation={true}
        initialRegion={
          myLocation
            ? {
                latitude: myLocation.latitude,
                longitude: myLocation.longitude,
                latitudeDelta: 0.02,
                longitudeDelta: 0.02,
              }
            : undefined
        }
      >
        {friends.map((f) => (
          <Marker
            key={f.user_id}
            coordinate={{ latitude: f.lat, longitude: f.lon }}
            title={f.name}
            description={`Обновлено: ${new Date(f.updated_at * 1000).toLocaleTimeString()}`}
          />
        ))}
      </MapView>

      <View style={styles.panel}>
        <Text style={styles.codeText}>Твой код: {inviteCode}</Text>
        <View style={styles.row}>
          <TextInput
            style={styles.input}
            placeholder="Код друга"
            value={friendInput}
            onChangeText={setFriendInput}
            autoCapitalize="characters"
          />
          <Button title="Добавить" onPress={handleAddFriend} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { flex: 1 },
  panel: {
    position: 'absolute',
    bottom: 30,
    left: 15,
    right: 15,
    backgroundColor: 'white',
    padding: 15,
    borderRadius: 12,
    elevation: 5,
  },
  codeText: { fontSize: 16, fontWeight: 'bold', marginBottom: 8 },
  row: { flexDirection: 'row', gap: 10 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ccc',
    paddingHorizontal: 10,
  },
});
