import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { SurveysService } from './surveys.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('Surveys')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('surveys')
export class SurveysController {
  constructor(private surveysService: SurveysService) {}

  @Post()
  create(@Body() body: any, @Request() req: any) {
    // Only these fields are taken from the client: who creates it and for which school
    // always come from the signed-in user.
    const { title, description, type, startDate, endDate, targetAudience, questions } = body;
    return this.surveysService.createSurvey({
      title, description, type, startDate, endDate, targetAudience, questions,
      createdBy: req.user.sub,
      schoolId: req.user.schoolId,
    });
  }

  @Get()
  findAll(
    @Request() req: any,
    @Query('type') type?: string,
    @Query('status') status?: string,
  ) {
    return this.surveysService.findAll({ type, status, schoolId: req.user.schoolId });
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.surveysService.findById(id);
  }

  @Patch(':id/activate')
  activate(@Param('id') id: string) {
    return this.surveysService.activate(id);
  }

  @Patch(':id/close')
  close(@Param('id') id: string) {
    return this.surveysService.close(id);
  }

  @Post(':id/respond')
  respond(@Param('id') surveyId: string, @Body() body: any, @Request() req: any) {
    return this.surveysService.submitResponse({
      surveyId,
      respondentId: req.user.sub,
      answers: body.answers,
    });
  }

  @Get(':id/results')
  getResults(@Param('id') id: string) {
    return this.surveysService.getSurveyResults(id);
  }
}
