import appJson from '../../app.json';
import googleServices from '../../google-services.json';

describe('app config', () => {
  it('uses the Android package registered with Firebase', () => {
    const registered = googleServices.client.map(
      (c: { client_info: { android_client_info: { package_name: string } } }) =>
        c.client_info.android_client_info.package_name,
    );
    expect(appJson.expo.android.package).toBe('com.rentify.app.development');
    expect(registered).toContain(appJson.expo.android.package);
  });

  it('targets Android only', () => {
    expect(appJson.expo.platforms).toEqual(['android']);
  });

  it('registers the dev client and React Native Firebase config plugins', () => {
    expect(appJson.expo.plugins).toEqual(
      expect.arrayContaining([
        'expo-dev-client',
        '@react-native-firebase/app',
        '@react-native-firebase/auth',
      ]),
    );
  });
});
