import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import type {
  FileFolder,
  FileFolderCreateRequest,
  FileFolderDeleteResponse,
  FileFoldersResponse,
  FileFolderUpdateRequest,
} from '@nexter/contracts';
import { fileFolderCreateRequestSchema, fileFolderUpdateRequestSchema } from '@nexter/contracts';
import { FilesNameValidationPipe } from './files-validation.pipe';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth.types';
import { FilesFoldersService } from './files-folders.service';

function metaFrom(request: FastifyRequest) {
  return {
    ip: request.ip,
    userAgent: request.headers['user-agent'],
  };
}

@ApiTags('file-folders')
@Controller('file-folders')
export class FileFoldersController {
  constructor(private readonly folders: FilesFoldersService) {}

  @Get()
  list(@CurrentAuth() auth: AuthContext): Promise<FileFoldersResponse> {
    return this.folders.list(auth.user.id);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new FilesNameValidationPipe(fileFolderCreateRequestSchema, 'folder'))
    body: FileFolderCreateRequest,
    @Req() request: FastifyRequest,
  ): Promise<FileFolder> {
    return this.folders.create(auth.user.id, body, metaFrom(request));
  }

  @Patch(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new FilesNameValidationPipe(fileFolderUpdateRequestSchema, 'folder'))
    body: FileFolderUpdateRequest,
    @Req() request: FastifyRequest,
  ): Promise<FileFolder> {
    return this.folders.update(auth.user.id, id, body, metaFrom(request));
  }

  @Delete(':id')
  remove(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: FastifyRequest,
  ): Promise<FileFolderDeleteResponse> {
    return this.folders.remove(auth.user.id, id, metaFrom(request));
  }
}
