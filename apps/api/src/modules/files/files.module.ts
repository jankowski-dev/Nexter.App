import { Module } from '@nestjs/common';
import { FileFoldersController } from './files-folders.controller';
import { FilesFoldersService } from './files-folders.service';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';

@Module({
  controllers: [FilesController, FileFoldersController],
  providers: [FilesService, FilesFoldersService],
})
export class FilesModule {}
