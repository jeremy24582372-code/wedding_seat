export async function performManualSave({ firebaseStatus, saveNow, toast }) {
  if (firebaseStatus === 'unconfigured') {
    toast.warn('本機模式，無法儲存至 Firebase');
    return { success: false, reason: 'unconfigured' };
  }

  try {
    await saveNow();
    toast.success('已手動儲存至 Firebase');
    return { success: true };
  } catch (error) {
    toast.error(`手動儲存失敗：${error.message}`);
    return { success: false, error };
  }
}
