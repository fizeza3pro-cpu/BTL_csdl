const maxFileSizeMb = 25
const maxStudentCsvBytes = 32_000

export const uploadConfig = {
  maxFilesPerUpload: 10,
  maxFileSizeMb,
  maxFileSizeBytes: maxFileSizeMb * 1024 * 1024,
  maxFilenameChars: 255,
  maxFileNoteChars: 500,
  maxStudentCsvBytes,
  maxStudentCsvKilobytes: maxStudentCsvBytes / 1000,
  maxStudentsPerImport: 500,
  maxMaterialTitleChars: 200,
  maxDescriptionChars: 10_000,
  maxTopicTitleChars: 150,
  acceptedExtensions: ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.txt', '.csv', '.zip'],
} as const

export const acceptedUploadTypes = uploadConfig.acceptedExtensions.join(',')

export const downloadConfig = {
  maxFilesPerBatch: 20,
} as const
