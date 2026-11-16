import {Platform} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type {TokenStorage} from './api';
const KEY='eight-guest-session';
export const tokenStorage:TokenStorage={
  async get(){return Platform.OS==='web'?globalThis.sessionStorage.getItem(KEY):SecureStore.getItemAsync(KEY);},
  async set(token){if(Platform.OS==='web')globalThis.sessionStorage.setItem(KEY,token);else await SecureStore.setItemAsync(KEY,token);},
  async remove(){if(Platform.OS==='web')globalThis.sessionStorage.removeItem(KEY);else await SecureStore.deleteItemAsync(KEY);}
};
