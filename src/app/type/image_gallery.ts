import { ImageMetadata } from "./image_meta_data";

export interface ImageGalleryProps {
  isOpen: boolean;
  images: ImageMetadata[];
  onClose: () => void;
  onViewImage: (imageDocId: string) => void;
  onDownloadImage: (imageDocId: string) => void;
  onRefresh: () => void;
}