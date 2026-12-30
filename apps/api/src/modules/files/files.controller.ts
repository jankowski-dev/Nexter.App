import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type {
  FileContentQuery,
  FileCreateRequest,
  FileDeleteQuery,
  FileItem,
  FileListQuery,
  FilesResponse,
  FileStats,
  FileStatsQuery,
  FileTrashEmptyResponse,
  FileUpdateRequest,
} from '@nexter/contracts';
import {
  fileContentQuerySchema,
  fileCreateRequestSchema,
  fileDeleteQuerySchema,
  fileListQuerySchema,
  fileStatsQuerySchema,
  fileUpdateRequestSchema,
} from '@nexter/contracts';
import { ZodValidationPipe } from '../../shared/validation/zod-validation.pipe';
import { FilesNameValidationPipe } from './files-validation.pipe';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth.types';
import { applyContentHeaders } from './files-inline';
import { FilesService } from './files.service';

function metaFrom(request: FastifyRequest) {
  return {
    ip: request.ip,
    userAgent: request.headers['user-agent'],
  };
}

@ApiTags('files')
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Get('stats')
  stats(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(fileStatsQuerySchema)) query: FileStatsQuery,
  ): Promise<FileStats> {
    return this.files.stats(auth.user.id, query);
  }

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(fileListQuerySchema)) query: FileListQuery,
  ): Promise<FilesResponse> {
    return this.files.list(auth.user.id, query);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new FilesNameValidationPipe(fileCreateRequestSchema, 'file')) body: FileCreateRequest,
    @Req() request: FastifyRequest,
  ): Promise<FileItem> {
    return this.files.create(auth.user.id, body, metaFrom(request));
  }

  @Post('trash/empty')
  @HttpCode(HttpStatus.OK)
  emptyTrash(
    @CurrentAuth() auth: AuthContext,
    @Req() request: FastifyRequest,
  ): Promise<FileTrashEmptyResponse> {
    return this.files.emptyTrash(auth.user.id, metaFrom(request));
  }

  @Patch(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new FilesNameValidationPipe(fileUpdateRequestSchema, 'file')) body: FileUpdateRequest,
    @Req() request: FastifyRequest,
  ): Promise<FileItem> {
    return this.files.update(auth.user.id, id, body, metaFrom(request));
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: FastifyRequest,
  ): Promise<FileItem> {
    return this.files.restore(auth.user.id, id, metaFrom(request));
  }

  @Get(':id/content')
  async content(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query(new ZodValidationPipe(fileContentQuerySchema)) query: FileContentQuery,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const file = await this.files.content(auth.user.id, id, query.disposition);
    applyContentHeaders(reply, { name: file.name, inlineMime: file.inlineMime });
    await reply.send(file.buffer);
  }

  @Delete(':id')
  remove(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query(new ZodValidationPipe(fileDeleteQuerySchema)) query: FileDeleteQuery,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    return this.files.remove(auth.user.id, id, { purge: query.purge }, metaFrom(request));
  }
}
