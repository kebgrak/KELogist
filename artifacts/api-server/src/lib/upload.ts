import multer from "multer";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const XLS_MIME = "application/vnd.ms-excel";
const ZIP_SIGNATURE = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (file.mimetype !== XLSX_MIME && file.mimetype !== XLS_MIME) {
      cb(new Error("Only Excel files are allowed"));
      return;
    }

    if (!file.originalname.endsWith(".xlsx") && !file.originalname.endsWith(".xls")) {
      cb(new Error("Only .xlsx and .xls files are allowed"));
      return;
    }

    cb(null, true);
  },
});
