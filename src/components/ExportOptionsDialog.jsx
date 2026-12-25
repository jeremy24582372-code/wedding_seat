import MobileOptionsDialog from './MobileOptionsDialog';

export default function ExportOptionsDialog({
  onClose,
  onExportJSON,
  onExportCSV,
  onExportPDF,
  onExportReceptionList,
  onExportCateringList,
  onExportFloorPDF,
  onExportFloorDesignPNG,
  onExportFloorDesignSVG,
  onExportPortableSnapshot,
}) {
  const groups = [
    {
      id: 'data',
      label: '資料檔案',
      options: [
        { id: 'btn-export-json', label: '匯出 JSON', onSelect: onExportJSON },
        { id: 'btn-export-csv', label: '匯出 Excel', onSelect: onExportCSV },
        {
          id: 'btn-export-portable-snapshot',
          label: '匯出備份',
          onSelect: onExportPortableSnapshot,
          dataTour: 'portable-snapshot-export',
        },
      ],
    },
    {
      id: 'print',
      label: '列印',
      options: [
        { id: 'btn-export-pdf', label: '座位清單 PDF', onSelect: onExportPDF },
        { id: 'btn-export-reception', label: '招待版 PDF', onSelect: onExportReceptionList },
        { id: 'btn-export-catering', label: '餐廳版 PDF', onSelect: onExportCateringList },
      ],
    },
    {
      id: 'floor-plan',
      label: '桌次圖',
      options: [
        { id: 'btn-export-floor-pdf', label: '桌次圖 PDF', onSelect: onExportFloorPDF },
        {
          id: 'btn-export-floor-design-png',
          label: '桌次圖 PNG',
          onSelect: onExportFloorDesignPNG,
          dataTour: 'floor-design-png',
        },
        { id: 'btn-export-floor-design-svg', label: '桌次圖 SVG', onSelect: onExportFloorDesignSVG },
      ],
    },
  ];

  return (
    <MobileOptionsDialog
      id="mobile-export-options-dialog"
      title="選擇匯出格式"
      description="選擇要下載、列印或備份的檔案。"
      groups={groups}
      onClose={onClose}
    />
  );
}
