import MobileOptionsDialog from './MobileOptionsDialog';

export default function ImportOptionsDialog({ onClose, onImportPortableSnapshot }) {
  const groups = [
    {
      id: 'backup',
      label: '活動備份',
      options: [
        {
          id: 'btn-import-portable-snapshot',
          label: '匯入完整快照',
          onSelect: onImportPortableSnapshot,
        },
      ],
    },
  ];

  return (
    <MobileOptionsDialog
      id="mobile-import-options-dialog"
      title="選擇匯入方式"
      description="從完整快照還原排座資料，支援 JSON 與加密快照。選擇檔案後，系統會再確認要建立新活動或覆蓋目前活動。"
      groups={groups}
      onClose={onClose}
    />
  );
}
