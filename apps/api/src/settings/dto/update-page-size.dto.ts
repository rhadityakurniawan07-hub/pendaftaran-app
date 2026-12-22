import { IsInt, Max, Min } from 'class-validator';

export class UpdatePageSizeDto {
  /** Jumlah baris Data Warga per halaman yang dapat diatur Admin. */
  @IsInt()
  @Min(1)
  @Max(1000)
  pageSize: number;
}
